"""
Printer Router — Endpoints for direct raw hardware printing without browser dialog.
"""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, List
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.sale import Sale
from app.services.invoice_service import get_store_settings
from app.services.printer_service import (
    get_available_printers,
    get_receipt_printer_name,
    get_label_printer_name,
    send_raw_to_printer,
    build_tspl_label,
    print_receipt_direct,
)

router = APIRouter(prefix="/printer", tags=["Printer"])


class DirectLabelRequest(BaseModel):
    product_name: str
    barcode: str
    price: Optional[float] = None
    store_name: Optional[str] = "MOIRA LUXE"
    tag_details: Optional[str] = None
    copies: Optional[int] = 1
    width_mm: Optional[float] = 50
    height_mm: Optional[float] = 30
    label_type: Optional[str] = "normal"  # "normal" or "tagging"
    printer_name: Optional[str] = None
    show_price: Optional[bool] = True
    show_header: Optional[bool] = True
    show_qr: Optional[bool] = False
    enabled_columns: Optional[List[int]] = None


@router.get("/list")
def list_printers():
    """List all locally installed Windows printers."""
    printers = get_available_printers()
    default_printer = get_receipt_printer_name()
    return {
        "printers": printers,
        "default": default_printer,
    }


@router.post("/print-label")
def direct_print_label(payload: DirectLabelRequest, db: Session = Depends(get_db)):
    """Send TSPL label command directly to DEV 632-L58P / Xprinter without browser popup."""
    try:
        store = get_store_settings(db)
        is_tagging = (payload.label_type == "tagging") or ((payload.width_mm or 50) <= 20 and (payload.height_mm or 30) >= 70)
        
        # Store / brand header (e.g. Moira Luxe)
        effective_store_name = payload.store_name or payload.tag_details or store.get("store_name", "Moira Luxe")

        raw_bytes = build_tspl_label(
            product_name=payload.product_name,
            barcode=payload.barcode,
            price=payload.price,
            store_name=effective_store_name,
            copies=payload.copies or 1,
            width_mm=payload.width_mm or (14.3 if is_tagging else 50),
            height_mm=payload.height_mm or (100.0 if is_tagging else 30),
            show_price=payload.show_price if payload.show_price is not None else True,
            show_header=payload.show_header if payload.show_header is not None else True,
            label_type="tagging" if is_tagging else "normal",
            show_qr=payload.show_qr or False,
            enabled_columns=payload.enabled_columns,
        )
        target_printer = payload.printer_name or get_label_printer_name()
        send_raw_to_printer(raw_bytes, target_printer)
        return {"status": "ok", "message": f"Sent {payload.copies} label(s) directly to printer"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Direct print failed: {str(e)}")


class DirectReceiptPayload(BaseModel):
    invoice_no: Optional[str] = None
    items: Optional[List[dict]] = None
    subtotal: Optional[float] = None
    discount: Optional[float] = 0.0
    tax: Optional[float] = 0.0
    tax_rate: Optional[float] = None
    tax_label: Optional[str] = None
    total: Optional[float] = None
    payment_method: Optional[str] = "CASH"
    store_name: Optional[str] = None
    store_address: Optional[str] = None
    store_phone: Optional[str] = None
    currency_symbol: Optional[str] = "Rs."
    paper_width: Optional[str] = "58mm"
    printer_name: Optional[str] = None


@router.post("/print-receipt/{sale_id}")
def direct_print_receipt(
    sale_id: int, 
    payload: Optional[DirectReceiptPayload] = None, 
    db: Session = Depends(get_db)
):
    """Send ESC/POS receipt commands directly to 58mm/80mm thermal printer without browser popup."""
    sale = db.query(Sale).filter(Sale.id == sale_id).first()
    store = get_store_settings(db)
    payment_method = "CASH"
    tax = 0.0
    tax_label = ""
    
    if sale:
        invoice_no = sale.invoice_no
        items_data = [
            {
                "name": item.product.name if item.product else "Item",
                "code": (item.product.sku or item.product.barcode) if item.product else "",
                "quantity": item.quantity,
                "price": item.unit_price if (hasattr(item, 'unit_price') and item.unit_price is not None) else (item.subtotal / item.quantity if item.quantity else item.subtotal),
                "discount": getattr(item, 'discount', 0.0) or 0.0,
                "amount": item.subtotal,
            }
            for item in sale.items
        ]
        subtotal = float(sale.subtotal or 0.0)
        discount = float(sale.discount or 0.0)
        tax = float(sale.tax or 0.0)
        total = float(sale.total or 0.0)
        payment_method = sale.payment_method or "CASH"

        if tax > 0:
            rates = [it.tax_rate for it in sale.items if getattr(it, 'tax_rate', 0) and it.tax_rate > 0]
            if rates and len(set(rates)) == 1:
                rate_val = rates[0]
                tax_label = f"GST ({int(rate_val) if rate_val.is_integer() else rate_val}%)"
            elif (subtotal - discount) > 0:
                calc_rate = round((tax / (subtotal - discount)) * 100, 1)
                tax_label = f"GST ({int(calc_rate) if calc_rate.is_integer() else calc_rate}%)"
            else:
                tax_label = "GST"
    elif payload and payload.invoice_no:
        invoice_no = payload.invoice_no
        items_data = payload.items or []
        subtotal = float(payload.subtotal or 0.0)
        discount = float(payload.discount or 0.0)
        tax = float(payload.tax or 0.0)
        total = float(payload.total or 0.0)
        payment_method = payload.payment_method or "CASH"
        if payload.tax_label:
            tax_label = payload.tax_label
        elif payload.tax_rate and tax > 0:
            tax_label = f"GST ({payload.tax_rate}%)"
        elif tax > 0:
            tax_label = "GST"
    else:
        raise HTTPException(status_code=404, detail="Sale not found")

    target_printer = (payload and payload.printer_name) or get_receipt_printer_name()
    chosen_width = ((payload and payload.paper_width) or store.get("receipt_width", "58mm")).upper()
    if "A4" in chosen_width or "A5" in chosen_width:
        chosen_width = "58mm"

    # Format creation date/time in Indian Standard Time (IST = UTC+5:30)
    created_at_str = None
    if sale and sale.created_at:
        try:
            from datetime import timedelta
            ist_time = sale.created_at + timedelta(hours=5, minutes=30)
            created_at_str = ist_time.strftime("%d-%m-%Y  %I:%M %p")
        except Exception:
            try:
                created_at_str = sale.created_at.strftime("%d-%m-%Y  %I:%M %p")
            except Exception:
                pass
    if not created_at_str:
        from datetime import datetime, timezone, timedelta
        IST = timezone(timedelta(hours=5, minutes=30))
        created_at_str = datetime.now(IST).strftime("%d-%m-%Y  %I:%M %p")

    cust_name = (sale and sale.customer_name) or "Walk-in Customer"
    cust_phone = (sale and sale.customer_phone) or "-"
    cust_place = (sale and sale.customer_place) or "Thuckalay"

    try:
        print_receipt_direct(
            invoice_no=invoice_no,
            items=items_data,
            subtotal=subtotal,
            discount=discount,
            tax=tax,
            tax_label=tax_label,
            total=total,
            store_name=(payload and payload.store_name) or store.get("store_name", "MOIRA LUXE"),
            store_address=(payload and payload.store_address) or store.get("store_address", "Thuckalay"),
            store_phone=(payload and payload.store_phone) or store.get("store_phone", "8438353504"),
            currency_symbol=(payload and payload.currency_symbol) or store.get("currency_symbol", "Rs."),
            paper_width=chosen_width.lower(),
            created_at=created_at_str,
            payment_method=payment_method,
            customer_name=cust_name,
            customer_phone=cust_phone,
            customer_place=cust_place,
            printer_name=target_printer,
        )
        return {"status": "ok", "printer_type": "thermal", "message": f"Printed receipt for {invoice_no}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Direct receipt print failed: {str(e)}")


@router.api_route("/test-receipt", methods=["GET", "POST"])
def direct_test_receipt(paper_width: Optional[str] = "58mm", db: Session = Depends(get_db)):
    """Print an instant test receipt directly to thermal printer with store details."""
    store = get_store_settings(db)
    chosen_width = str(paper_width or store.get("receipt_width", "58mm"))
    if "A4" in chosen_width.upper() or "A5" in chosen_width.upper():
        chosen_width = "58mm"
    
    test_items = [
        {"name": "Moira Silk Saree", "quantity": 1, "price": 1499.00},
        {"name": "Cotton Kurti (M)", "quantity": 2, "price": 998.00},
        {"name": "Printed Scarf", "quantity": 1, "price": 299.00},
    ]
    subtotal = 2796.00
    discount = 196.00
    total = 2600.00
    
    try:
        print_receipt_direct(
            invoice_no="TEST-0001",
            items=test_items,
            subtotal=subtotal,
            discount=discount,
            tax=189.00,
            tax_label="GST (3%)",
            total=total,
            store_name=store.get("store_name", "MOIRA LUXE"),
            store_address=store.get("store_address", "Fashion Street, Retail Hub"),
            store_phone=store.get("store_phone", "9876543210"),
            currency_symbol=store.get("currency_symbol", "Rs."),
            paper_width=chosen_width,
        )
        return {"status": "ok", "message": f"Printed test receipt ({chosen_width})"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Direct test receipt print failed: {str(e)}")


@router.api_route("/test-label", methods=["GET", "POST"])
def direct_test_label(label_size: Optional[str] = "14x100mm", db: Session = Depends(get_db)):
    """Print an instant test sample label directly to the thermal label printer."""
    store = get_store_settings(db)
    size_str = str(label_size or "").lower()
    is_jewellery = "14" in size_str or "100" in size_str
    width = 14.3 if is_jewellery else (50.0 if "50" in size_str else 40.0)
    height = 100.0 if is_jewellery else (25.0 if "25" in size_str else 30.0)

    try:
        raw_bytes = build_tspl_label(
            product_name="24K GOLD RING" if is_jewellery else "Moira Luxury Item",
            barcode="94685000" if is_jewellery else "ML-10023",
            price=26900.0 if is_jewellery else 1299.0,
            store_name="wt. 2.5gm" if is_jewellery else store.get("store_name", "MOIRA LUXE"),
            copies=1,
            width_mm=width,
            height_mm=height,
            show_price=True,
            show_header=True,
        )
        target_printer = get_label_printer_name()
        send_raw_to_printer(raw_bytes, target_printer)
        return {"status": "ok", "message": f"Sent sample {label_size} label directly to printer"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Direct test label print failed: {str(e)}")

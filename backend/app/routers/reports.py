"""
Reports router — dashboard stats and business reports.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from datetime import datetime, timezone, timedelta
from typing import Optional

from app.database import get_db
from app.auth import get_current_user
from app.services.report_service import (
    get_dashboard_stats,
    get_sales_by_date_range,
    get_product_sales_report,
    get_itemized_sales_report,
    get_customer_traffic_report,
    get_monitoring_report,
    get_product_inventory_report,
)

router = APIRouter(prefix="/reports", tags=["Reports"])

IST_OFFSET = timedelta(hours=5, minutes=30)


def _parse_ist_to_utc(date_str: Optional[str]) -> Optional[datetime]:
    if not date_str:
        return None
    dt = datetime.fromisoformat(date_str)
    if dt.tzinfo is None:
        return dt - IST_OFFSET
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Get dashboard overview statistics with fast caching."""
    from app.cache import cache
    cached = cache.get("reports_dashboard_stats")
    if cached is not None:
        return cached

    stats = get_dashboard_stats(db)
    cache.set("reports_dashboard_stats", stats, ttl=60)  # 1 min cache
    return stats


@router.get("/sales-by-date")
def sales_by_date(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get daily sales summary for a date range with caching."""
    cache_key = f"reports_sales_by_date_{start_date}_{end_date}"
    from app.cache import cache
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    if not start_date:
        start = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=30)
    else:
        start = _parse_ist_to_utc(start_date)

    if not end_date:
        end = datetime.now(timezone.utc).replace(tzinfo=None)
    else:
        end = _parse_ist_to_utc(end_date)

    result = get_sales_by_date_range(db, start, end)
    cache.set(cache_key, result, ttl=120)  # 2 min cache
    return result


@router.get("/product-sales")
def product_sales(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get product-wise sales report."""
    start = _parse_ist_to_utc(start_date)
    end = _parse_ist_to_utc(end_date)
    return get_product_sales_report(db, start, end)


@router.get("/product-inventory")
def product_inventory(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get full product inventory report with stock levels and period sales performance."""
    start = _parse_ist_to_utc(start_date)
    end = _parse_ist_to_utc(end_date)
    return get_product_inventory_report(db, start, end)


@router.get("/itemized-sales")
def itemized_sales(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get detailed line-by-line itemized sales."""
    start = _parse_ist_to_utc(start_date)
    end = _parse_ist_to_utc(end_date)
    return get_itemized_sales_report(db, start, end)


@router.get("/customer-traffic")
def customer_traffic(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get customer traffic report."""
    start = _parse_ist_to_utc(start_date)
    end = _parse_ist_to_utc(end_date)
    return get_customer_traffic_report(db, start, end)


@router.get("/monitoring")
def monitoring(
    period: str = Query("daily", pattern="^(daily|monthly)$"),
    group_by: str = Query("overall", pattern="^(overall|product)$"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get monitoring trends (daily/monthly, overall/product)."""
    start = _parse_ist_to_utc(start_date)
    end = _parse_ist_to_utc(end_date)
    return get_monitoring_report(db, period, group_by, start, end)


@router.get("/customer-detail")
def customer_detail(
    phone: str = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Get full purchase history for a specific customer by phone number."""
    from app.models.sale import Sale
    from app.models.sale_item import SaleItem

    from sqlalchemy.orm import joinedload
    sales = db.query(Sale).options(joinedload(Sale.items).joinedload(SaleItem.product)).filter(
        Sale.customer_phone == phone,
        Sale.status == "completed"
    ).order_by(Sale.created_at.desc()).all()

    result = []
    for s in sales:
        items = []
        for item in s.items:
            items.append({
                "product_name": item.product.name if item.product else "Unknown",
                "barcode": item.product.barcode if item.product else None,
                "quantity": item.quantity,
                "unit_price": item.unit_price,
                "subtotal": item.subtotal,
            })
        result.append({
            "id": s.id,
            "invoice_no": s.invoice_no,
            "total": s.total,
            "payment_method": s.payment_method,
            "created_at": (s.created_at.replace(tzinfo=timezone.utc).isoformat() if s.created_at.tzinfo is None else s.created_at.isoformat()) if s.created_at else None,
            "items": items,
        })

    # Get customer info from first sale
    first = sales[0] if sales else None
    return {
        "name": first.customer_name if first else phone,
        "phone": phone,
        "place": first.customer_place if first else None,
        "email": first.customer_email if first else None,
        "total_visits": len(sales),
        "total_spent": sum(s.total for s in sales),
        "purchases": result,
    }

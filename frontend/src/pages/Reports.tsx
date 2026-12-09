import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/client';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { BarChart3, X, Phone, MapPin, Mail, ShoppingBag, ChevronRight, Search, Receipt, Eye } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import Pagination from '../components/Pagination';
import ExportPeriodMenu, { type ExportPeriodMode } from '../components/ExportPeriodMenu';
import { formatDateTime } from '../utils/date';

export default function Reports() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'sales' | 'bills' | 'products' | 'inventory' | 'customers' | 'monitoring'>('sales');
  const [salesData, setSalesData] = useState<any[]>([]);
  const [billsData, setBillsData] = useState<any[]>([]);
  const [productData, setProductData] = useState<any[]>([]);
  const [itemizedData, setItemizedData] = useState<any[]>([]);
  const [customerTrafficData, setCustomerTrafficData] = useState<any[]>([]);
  const [monitoringData, setMonitoringData] = useState<any[]>([]);
  const [inventoryData, setInventoryData] = useState<any[]>([]);

  const [monitoringPeriod, setMonitoringPeriod] = useState<'daily' | 'monthly'>('daily');
  const [monitoringGroup, setMonitoringGroup] = useState<'overall' | 'product'>('overall');
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [openExportMenu, setOpenExportMenu] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const getLocalDateStr = (d: Date = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const applyPreset = (preset: 'today' | 'month' | '30days' | 'all') => {
    const now = new Date();
    const todayStr = getLocalDateStr(now);
    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'month') {
      const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      setStartDate(monthStart);
      setEndDate(todayStr);
    } else if (preset === '30days') {
      const past = new Date(now);
      past.setDate(past.getDate() - 29);
      setStartDate(getLocalDateStr(past));
      setEndDate(todayStr);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  const todayStr = getLocalDateStr();
  const monthStartStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;
  const isTodayActive = startDate === todayStr && endDate === todayStr;
  const isMonthActive = startDate === monthStartStr && endDate === todayStr;
  const isAllActive = !startDate && !endDate;

  const [customExportStart, setCustomExportStart] = useState(() => getLocalDateStr());
  const [customExportEnd, setCustomExportEnd] = useState(() => getLocalDateStr());

  const [currentPageSales, setCurrentPageSales] = useState(1);
  const [currentPageBills, setCurrentPageBills] = useState(1);
  const [billSearch, setBillSearch] = useState('');
  const [billPaymentFilter, setBillPaymentFilter] = useState('');
  const [billStatusFilter, setBillStatusFilter] = useState('');
  const [currentPageProducts, setCurrentPageProducts] = useState(1);
  const [currentPageInventory, setCurrentPageInventory] = useState(1);
  const [currentPageCustomer, setCurrentPageCustomer] = useState(1);
  const [currentPageMonitoring, setCurrentPageMonitoring] = useState(1);
  const [inventorySearch, setInventorySearch] = useState('');
  const itemsPerPage = 15;

  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [customerDetail, setCustomerDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Monitoring detail drawer
  const [selectedMonitoringRow, setSelectedMonitoringRow] = useState<any>(null);
  const [monitoringDetailData, setMonitoringDetailData] = useState<any[] | null>(null);
  const [loadingMonitoringDetail, setLoadingMonitoringDetail] = useState(false);

  const openMonitoringDetail = async (row: any) => {
    setSelectedMonitoringRow(row);
    setLoadingMonitoringDetail(true);
    try {
      const dateStr = row.date;
      let start_date, end_date;
      if (dateStr.length === 7) { // YYYY-MM
        const [y, m] = dateStr.split('-');
        start_date = `${dateStr}-01T00:00:00`;
        const lastDay = new Date(parseInt(y), parseInt(m), 0).getDate();
        end_date = `${dateStr}-${lastDay}T23:59:59`;
      } else {
        start_date = `${dateStr}T00:00:00`;
        end_date = `${dateStr}T23:59:59`;
      }

      if (monitoringGroup === 'overall') {
        const res = await api.get('/reports/product-sales', { params: { start_date, end_date } });
        setMonitoringDetailData(res.data);
      } else {
        const res = await api.get('/reports/itemized-sales', { params: { start_date, end_date } });
        // Filter itemized sales by product_name
        const filtered = res.data.filter((item: any) => item.product_name === row.product_name);
        setMonitoringDetailData(filtered);
      }
    } catch (err) {
      setMonitoringDetailData([]);
    }
    setLoadingMonitoringDetail(false);
  };

  const openCustomerDetail = async (c: any) => {
    setSelectedCustomer(c);
    setLoadingDetail(true);
    try {
      const res = await api.get('/reports/customer-detail', { params: { phone: c.customer_phone } });
      setCustomerDetail(res.data);
    } catch {
      setCustomerDetail(null);
    }
    setLoadingDetail(false);
  };

  const fmt = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const params: any = {};
        if (startDate) params.start_date = `${startDate}T00:00:00`;
        if (endDate) params.end_date = `${endDate}T23:59:59`;

        const [salesRes, billsRes, productRes, itemizedRes, customerRes, monitoringRes, inventoryRes] = await Promise.all([
          api.get('/reports/sales-by-date', { params }),
          api.get('/sales', { params: { ...params, limit: 2000 } }),
          api.get('/reports/product-sales', { params }),
          api.get('/reports/itemized-sales', { params }),
          api.get('/reports/customer-traffic', { params }),
          api.get('/reports/monitoring', { params: { ...params, period: monitoringPeriod, group_by: monitoringGroup } }),
          api.get('/reports/product-inventory', { params })
        ]);
        setSalesData(salesRes.data);
        setBillsData(billsRes.data);
        setProductData(productRes.data);
        setItemizedData(itemizedRes.data);
        setCustomerTrafficData(customerRes.data);
        setMonitoringData(monitoringRes.data);
        setInventoryData(inventoryRes.data);
      } catch (err) {
        console.error("Failed to load reports", err);
      }
      setLoading(false);
    };
    fetchData();
  }, [startDate, endDate, monitoringPeriod, monitoringGroup]);

  const saveWorkbookFile = async (workbook: ExcelJS.Workbook, filename: string, successLabel: string) => {
    const buffer = await workbook.xlsx.writeBuffer();
    // @ts-ignore
    if (window.pywebview && window.pywebview.api && window.pywebview.api.save_excel) {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 8192) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 8192)));
      }
      const base64 = btoa(binary);
      // @ts-ignore
      const saved = await window.pywebview.api.save_excel(base64, filename);
      if (saved) {
        toast.success(`${successLabel} saved successfully!`);
      }
    } else {
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(blob, filename);
      toast.success(`${successLabel} downloaded!`);
    }
  };

  const addSalesHistoryWorksheet = (workbook: ExcelJS.Workbook, bills: any[]) => {
    const wsBills = workbook.addWorksheet('Sales History');
    wsBills.columns = [
      { header: 'Invoice', key: 'invoice_no', width: 22 },
      { header: 'Date & Time', key: 'date_time', width: 24 },
      { header: 'Cashier', key: 'cashier', width: 16 },
      { header: 'Customer', key: 'customer', width: 22 },
      { header: 'Items', key: 'items_count', width: 10, style: { numFmt: '#,##0' } },
      { header: 'Payment', key: 'payment_method', width: 14 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Total', key: 'total', width: 16, style: { numFmt: '₹#,##0.00' } },
    ];

    const rowsBills = bills.map((b: any) => [
      b.invoice_no,
      b.created_at ? formatDateTime(b.created_at) : '-',
      b.user_name || 'Admin',
      b.customer_name || 'Walk-in',
      Number(b.items_count || 0),
      (b.payment_method || '-').toUpperCase(),
      (b.status || '-').toUpperCase(),
      Number(b.total || 0),
    ]);

    if (rowsBills.length > 0) {
      wsBills.addTable({
        name: 'SalesHistoryTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium2', showRowStripes: true },
        columns: [
          { name: 'Invoice', filterButton: true },
          { name: 'Date & Time', filterButton: true },
          { name: 'Cashier', filterButton: true },
          { name: 'Customer', filterButton: true },
          { name: 'Items', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Payment', filterButton: true },
          { name: 'Status', filterButton: true },
          { name: 'Total', filterButton: true, totalsRowFunction: 'sum' },
        ],
        rows: rowsBills,
      });
      wsBills.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };

  const addItemizedSalesWorksheet = (workbook: ExcelJS.Workbook, items: any[]) => {
    const wsItemized = workbook.addWorksheet('Detailed Sales');
    wsItemized.columns = [
      { header: 'Date & Time', key: 'date', width: 20 },
      { header: 'Invoice No', key: 'invoice_no', width: 22 },
      { header: 'Product Name', key: 'product_name', width: 35 },
      { header: 'Barcode', key: 'barcode', width: 18 },
      { header: 'Qty', key: 'quantity', width: 10, style: { numFmt: '#,##0' } },
      { header: 'Price', key: 'price', width: 15, style: { numFmt: '₹#,##0.00' } },
      { header: 'Tax', key: 'tax', width: 15, style: { numFmt: '₹#,##0.00' } },
      { header: 'Total', key: 'total', width: 15, style: { numFmt: '₹#,##0.00' } },
      { header: 'Profit', key: 'profit', width: 15, style: { numFmt: '₹#,##0.00' } },
    ];
    const rowsItemized = items.map((d: any) => [
      d.date, d.invoice_no, d.product_name || '-', d.barcode || '-', d.quantity, d.price, d.tax, d.total, d.profit
    ]);
    if (rowsItemized.length > 0) {
      wsItemized.addTable({
        name: 'ItemizedTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium4', showRowStripes: true },
        columns: [
          { name: 'Date & Time', filterButton: true },
          { name: 'Invoice No', filterButton: true },
          { name: 'Product Name', filterButton: true },
          { name: 'Barcode', filterButton: true },
          { name: 'Qty', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Price', filterButton: true },
          { name: 'Tax', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Profit', filterButton: true, totalsRowFunction: 'sum' },
        ],
        rows: rowsItemized,
      });
      wsItemized.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };

  const addDailySalesWorksheet = (workbook: ExcelJS.Workbook, sales: any[]) => {
    const wsSales = workbook.addWorksheet('Daily Sales Summary');
    wsSales.columns = [
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Bills Count', key: 'bills', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Total Sales', key: 'sales', width: 20, style: { numFmt: '₹#,##0.00' } },
      { header: 'Discount', key: 'discount', width: 20, style: { numFmt: '₹#,##0.00' } },
      { header: 'Tax', key: 'tax', width: 20, style: { numFmt: '₹#,##0.00' } },
      { header: 'Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
    ];
    const rowsSales = sales.map((d: any) => [d.date, d.total_bills, d.total_sales, d.total_discount, d.total_tax, d.total_profit]);
    if (rowsSales.length > 0) {
      wsSales.addTable({
        name: 'SalesTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium2', showRowStripes: true },
        columns: [
          { name: 'Date', filterButton: true },
          { name: 'Bills Count', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total Sales', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Discount', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Tax', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Profit', filterButton: true, totalsRowFunction: 'sum' },
        ],
        rows: rowsSales,
      });
      wsSales.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };

  const addProductSalesWorksheet = (workbook: ExcelJS.Workbook, products: any[]) => {
    const wsProd = workbook.addWorksheet('Product Sales');
    wsProd.columns = [
      { header: 'Rank', key: 'rank', width: 10, style: { numFmt: '#,##0' } },
      { header: 'Product Name', key: 'product', width: 40 },
      { header: 'Barcode', key: 'barcode', width: 20 },
      { header: 'Units Sold', key: 'units', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Total Revenue', key: 'revenue', width: 20, style: { numFmt: '₹#,##0.00' } },
      { header: 'Total Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
    ];
    const rowsProd = products.map((p: any, i: number) => [i + 1, p.product_name || '-', p.barcode || '-', p.total_qty_sold, p.total_revenue, p.total_profit]);
    if (rowsProd.length > 0) {
      wsProd.addTable({
        name: 'ProductsTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium3', showRowStripes: true },
        columns: [
          { name: 'Rank', filterButton: true },
          { name: 'Product Name', filterButton: true },
          { name: 'Barcode', filterButton: true },
          { name: 'Units Sold', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total Revenue', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total Profit', filterButton: true, totalsRowFunction: 'sum' },
        ],
        rows: rowsProd,
      });
      wsProd.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };

  const addCustomerTrafficWorksheet = (workbook: ExcelJS.Workbook, customers: any[]) => {
    const wsCustomer = workbook.addWorksheet('Customer Traffic');
    wsCustomer.columns = [
      { header: 'Rank', key: 'rank', width: 10, style: { numFmt: '#,##0' } },
      { header: 'Customer Name', key: 'name', width: 30 },
      { header: 'Phone', key: 'phone', width: 20 },
      { header: 'Total Visits', key: 'visits', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Total Spent', key: 'spent', width: 20, style: { numFmt: '₹#,##0.00' } },
      { header: 'Last Visit', key: 'last_visit', width: 25 },
    ];
    const rowsCustomer = customers.map((c: any, i: number) => [
      i + 1, c.customer_name || 'Unknown', c.customer_phone, c.total_visits, c.total_spent,
      c.last_visit ? formatDateTime(c.last_visit) : '-'
    ]);
    if (rowsCustomer.length > 0) {
      wsCustomer.addTable({
        name: 'CustomersTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium5', showRowStripes: true },
        columns: [
          { name: 'Rank', filterButton: true },
          { name: 'Customer Name', filterButton: true },
          { name: 'Phone', filterButton: true },
          { name: 'Total Visits', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total Spent', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Last Visit', filterButton: true },
        ],
        rows: rowsCustomer,
      });
      wsCustomer.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };

  const addMonitoringWorksheet = (workbook: ExcelJS.Workbook, monitoring: any[]) => {
    if (!monitoring || monitoring.length === 0) return;
    const wsMonitoring = workbook.addWorksheet('Monitoring Data');
    if (monitoringGroup === 'overall') {
      wsMonitoring.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Bills Count', key: 'bills', width: 15, style: { numFmt: '#,##0' } },
        { header: 'Total Sales', key: 'sales', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Total Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
      ];
      wsMonitoring.addTable({
        name: 'MonitoringOverallTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium6', showRowStripes: true },
        columns: [
          { name: 'Date', filterButton: true },
          { name: 'Bills Count', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total Sales', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Total Profit', filterButton: true, totalsRowFunction: 'sum' },
        ],
        rows: monitoring.map((d: any) => [d.date, d.total_bills, d.total_sales, d.total_profit]),
      });
    } else {
      wsMonitoring.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Product Name', key: 'product', width: 40 },
        { header: 'Units Sold', key: 'qty', width: 15, style: { numFmt: '#,##0' } },
        { header: 'Revenue', key: 'revenue', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
      ];
      wsMonitoring.addTable({
        name: 'MonitoringProductTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium6', showRowStripes: true },
        columns: [
          { name: 'Date', filterButton: true },
          { name: 'Product Name', filterButton: true },
          { name: 'Units Sold', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Revenue', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Profit', filterButton: true, totalsRowFunction: 'sum' },
        ],
        rows: monitoring.map((d: any) => [d.date, d.product_name, d.qty_sold, d.revenue, d.profit]),
      });
    }
    wsMonitoring.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  };

  const addProductInventoryWorksheet = (workbook: ExcelJS.Workbook, inventory: any[]) => {
    const wsInventory = workbook.addWorksheet('Overall Product Inventory', { views: [{ showGridLines: true }] });
    wsInventory.columns = [
      { header: 'Product Name', key: 'product_name', width: 32 },
      { header: 'Barcode', key: 'barcode', width: 18 },
      { header: 'SKU', key: 'sku', width: 16 },
      { header: 'Category', key: 'category_name', width: 22 },
      { header: 'Stock Qty', key: 'stock_qty', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Unit', key: 'unit', width: 10 },
      { header: 'Buy Price', key: 'purchase_price', width: 15, style: { numFmt: '₹#,##0.00' } },
      { header: 'Sell Price', key: 'selling_price', width: 15, style: { numFmt: '₹#,##0.00' } },
      { header: 'Margin %', key: 'margin_pct', width: 12, style: { numFmt: '0.00"%"' } },
      { header: 'Cost Value', key: 'stock_cost_value', width: 18, style: { numFmt: '₹#,##0.00' } },
      { header: 'Retail Value', key: 'stock_retail_value', width: 18, style: { numFmt: '₹#,##0.00' } },
      { header: 'Units Sold', key: 'units_sold', width: 14, style: { numFmt: '#,##0' } },
      { header: 'Revenue', key: 'revenue', width: 16, style: { numFmt: '₹#,##0.00' } },
      { header: 'Profit', key: 'profit', width: 16, style: { numFmt: '₹#,##0.00' } },
      { header: 'Status', key: 'status', width: 12 },
    ];
    const rowsInventory = inventory.map((d: any) => [
      d.product_name, d.barcode || '-', d.sku || '-', d.category_name, d.stock_qty, d.unit,
      d.purchase_price, d.selling_price, d.margin_pct, d.stock_cost_value, d.stock_retail_value,
      d.units_sold, d.revenue, d.profit, (d.status || 'ACTIVE').toUpperCase(),
    ]);
    if (rowsInventory.length > 0) {
      wsInventory.addTable({
        name: 'OverallInventoryTable',
        ref: 'A1',
        headerRow: true,
        totalsRow: true,
        style: { theme: 'TableStyleMedium7', showRowStripes: true },
        columns: [
          { name: 'Product Name', filterButton: true },
          { name: 'Barcode', filterButton: true },
          { name: 'SKU', filterButton: true },
          { name: 'Category', filterButton: true },
          { name: 'Stock Qty', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Unit', filterButton: true },
          { name: 'Buy Price', filterButton: true },
          { name: 'Sell Price', filterButton: true },
          { name: 'Margin %', filterButton: true, totalsRowFunction: 'average' },
          { name: 'Cost Value', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Retail Value', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Units Sold', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Revenue', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Profit', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Status', filterButton: true },
        ],
        rows: rowsInventory,
      });
      const headerRow = wsInventory.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.height = 24;
    }
  };

  type ExportSection = 'workbook' | 'sales' | 'bills' | 'products' | 'inventory' | 'customers' | 'monitoring';

  const exportSection = async (section: ExportSection, mode: ExportPeriodMode, currentRows?: any[]) => {
    setOpenExportMenu(null);
    setExporting(true);
    try {
      const now = new Date();
      const tStr = getLocalDateStr(now);
      let params: any = {};
      let periodSuffix = tStr;

      if (mode === 'today') {
        params = { start_date: `${tStr}T00:00:00`, end_date: `${tStr}T23:59:59` };
        periodSuffix = `Today_${tStr}`;
      } else if (mode === 'month') {
        const mStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        params = { start_date: `${mStart}T00:00:00`, end_date: `${tStr}T23:59:59` };
        periodSuffix = `Month_${tStr.slice(0, 7)}`;
      } else if (mode === 'custom') {
        const sStr = customExportStart || tStr;
        const eStr = customExportEnd || sStr;
        if (sStr > eStr) {
          toast.error('From date cannot be after To date');
          setExporting(false);
          return;
        }
        params = { start_date: `${sStr}T00:00:00`, end_date: `${eStr}T23:59:59` };
        periodSuffix = `${sStr}_to_${eStr}`;
      } else if (mode === 'all') {
        params = section === 'sales' ? { start_date: '2020-01-01T00:00:00', end_date: `${tStr}T23:59:59` } : {};
        periodSuffix = `All_Time_${tStr}`;
      } else {
        periodSuffix = startDate && endDate ? `${startDate}_to_${endDate}` : `Filtered_${tStr}`;
      }

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'MOIRA LUXE';
      workbook.created = new Date();

      if (section === 'workbook') {
        const [salesRes, billsRes, productRes, itemizedRes, customerRes, monitoringRes, inventoryRes] =
          mode === 'current'
            ? [
                { data: salesData },
                { data: billsData },
                { data: productData },
                { data: itemizedData },
                { data: customerTrafficData },
                { data: monitoringData },
                { data: inventoryData },
              ]
            : await Promise.all([
                api.get('/reports/sales-by-date', { params }),
                api.get('/sales', { params: { ...params, limit: 5000 } }),
                api.get('/reports/product-sales', { params }),
                api.get('/reports/itemized-sales', { params }),
                api.get('/reports/customer-traffic', { params }),
                api.get('/reports/monitoring', { params: { ...params, period: monitoringPeriod, group_by: monitoringGroup } }),
                api.get('/reports/product-inventory', { params }),
              ]);
        addSalesHistoryWorksheet(workbook, billsRes.data);
        addItemizedSalesWorksheet(workbook, itemizedRes.data);
        addDailySalesWorksheet(workbook, salesRes.data);
        addProductSalesWorksheet(workbook, productRes.data);
        addCustomerTrafficWorksheet(workbook, customerRes.data);
        addMonitoringWorksheet(workbook, monitoringRes.data);
        addProductInventoryWorksheet(workbook, inventoryRes.data);
        await saveWorkbookFile(workbook, `Business_Report_${periodSuffix}.xlsx`, 'Full Workbook');
        return;
      }

      const getRows = async (endpoint: string, fallback: any[], extraParams: any = {}) => {
        if (mode === 'current') return currentRows || fallback;
        const res = await api.get(endpoint, { params: { ...params, ...extraParams } });
        return res.data || [];
      };

      const sectionMap: Record<Exclude<ExportSection, 'workbook'>, { file: string; label: string; run: () => Promise<number> }> = {
        sales: {
          file: `Sales_Report_${periodSuffix}.xlsx`,
          label: 'Sales Report',
          run: async () => {
            const rows = await getRows('/reports/sales-by-date', salesData);
            addDailySalesWorksheet(workbook, rows);
            return rows.length;
          },
        },
        bills: {
          file: `Sales_History_${periodSuffix}.xlsx`,
          label: 'Sales History Report',
          run: async () => {
            const rows = await getRows('/sales', billsData, { limit: 5000 });
            addSalesHistoryWorksheet(workbook, rows);
            return rows.length;
          },
        },
        products: {
          file: `Product_Sales_${periodSuffix}.xlsx`,
          label: 'Product Sales Report',
          run: async () => {
            const rows = await getRows('/reports/product-sales', productData);
            addProductSalesWorksheet(workbook, rows);
            return rows.length;
          },
        },
        inventory: {
          file: `Product_Inventory_${periodSuffix}.xlsx`,
          label: 'Product Inventory Report',
          run: async () => {
            const rows = await getRows('/reports/product-inventory', inventoryData);
            addProductInventoryWorksheet(workbook, rows);
            return rows.length;
          },
        },
        customers: {
          file: `Customer_Traffic_${periodSuffix}.xlsx`,
          label: 'Customer Traffic Report',
          run: async () => {
            const rows = await getRows('/reports/customer-traffic', customerTrafficData);
            addCustomerTrafficWorksheet(workbook, rows);
            return rows.length;
          },
        },
        monitoring: {
          file: `Monitoring_${monitoringGroup}_${periodSuffix}.xlsx`,
          label: 'Monitoring Report',
          run: async () => {
            const rows = await getRows('/reports/monitoring', monitoringData, { period: monitoringPeriod, group_by: monitoringGroup });
            addMonitoringWorksheet(workbook, rows);
            return rows.length;
          },
        },
      };

      const cfg = sectionMap[section];
      const count = await cfg.run();
      if (count === 0) {
        toast.error(`No ${cfg.label.toLowerCase()} records found for this period`);
        return;
      }
      await saveWorkbookFile(workbook, cfg.file, cfg.label);
    } catch (err: any) {
      console.error(err);
      toast.error('Export failed: ' + (err.message || 'Unknown error'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Reports</h1>
        <p className="text-sm text-text-muted">Business analytics and insights</p>
      </div>

      <div className="flex justify-between items-center flex-wrap gap-3">
        <div className="flex gap-1 rounded-xl border border-border bg-bg-card p-1 flex-wrap">
          <button onClick={() => setTab('sales')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'sales' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Sales Report</button>
          <button onClick={() => setTab('bills')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'bills' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Sales History</button>
          <button onClick={() => setTab('products')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'products' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Product Sales</button>
          <button onClick={() => setTab('inventory')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'inventory' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Overall Products</button>
          <button onClick={() => setTab('customers')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'customers' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Customer Traffic</button>
          <button onClick={() => setTab('monitoring')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'monitoring' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Monitoring</button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-card p-1">
            <button
              type="button"
              onClick={() => applyPreset('today')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all ${isTodayActive ? 'bg-accent text-white shadow-sm' : 'text-text-muted hover:text-text-primary'}`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyPreset('month')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all ${isMonthActive ? 'bg-accent text-white shadow-sm' : 'text-text-muted hover:text-text-primary'}`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all ${isAllActive ? 'bg-accent text-white shadow-sm' : 'text-text-muted hover:text-text-primary'}`}
            >
              All
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text-primary" />
            <span className="text-text-muted text-sm">to</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text-primary" />
          </div>
          <ExportPeriodMenu
            label="Export Products"
            isOpen={openExportMenu === 'top-inventory'}
            onToggle={() => setOpenExportMenu(openExportMenu === 'top-inventory' ? null : 'top-inventory')}
            onClose={() => setOpenExportMenu(null)}
            exporting={exporting}
            disabled={loading}
            variant="secondary"
            customStart={customExportStart}
            customEnd={customExportEnd}
            onCustomStartChange={setCustomExportStart}
            onCustomEndChange={setCustomExportEnd}
            onExport={(m) => exportSection('inventory', m, inventoryData)}
            currentCount={inventoryData.length}
            todaySubtitle="Products & today's activity"
            allTimeSubtitle="All products in inventory"
          />
          <ExportPeriodMenu
            label="Full Workbook"
            isOpen={openExportMenu === 'top-workbook'}
            onToggle={() => setOpenExportMenu(openExportMenu === 'top-workbook' ? null : 'top-workbook')}
            onClose={() => setOpenExportMenu(null)}
            exporting={exporting}
            disabled={loading}
            variant="primary"
            customStart={customExportStart}
            customEnd={customExportEnd}
            onCustomStartChange={setCustomExportStart}
            onCustomEndChange={setCustomExportEnd}
            onExport={(m) => exportSection('workbook', m)}
            todaySubtitle="Only today's bills, items & profit"
            allTimeSubtitle="All bills, items & profit"
          />
        </div>
      </div>

      {(() => {
        const totalPagesSales = Math.ceil(salesData.length / itemsPerPage);
        const paginatedSales = salesData.slice((currentPageSales - 1) * itemsPerPage, currentPageSales * itemsPerPage);

        const filteredBills = billsData.filter((b: any) => {
          if (billPaymentFilter && b.payment_method?.toLowerCase() !== billPaymentFilter) return false;
          if (billStatusFilter && b.status?.toLowerCase() !== billStatusFilter) return false;
          if (billSearch.trim()) {
            const q = billSearch.trim().toLowerCase();
            if (
              !b.invoice_no?.toLowerCase().includes(q) &&
              !b.customer_name?.toLowerCase().includes(q) &&
              !b.user_name?.toLowerCase().includes(q)
            ) {
              return false;
            }
          }
          return true;
        });
        const totalPagesBills = Math.ceil(filteredBills.length / itemsPerPage);
        const paginatedBills = filteredBills.slice((currentPageBills - 1) * itemsPerPage, currentPageBills * itemsPerPage);

        const totalPagesProducts = Math.ceil(productData.length / itemsPerPage);
        const paginatedProducts = productData.slice((currentPageProducts - 1) * itemsPerPage, currentPageProducts * itemsPerPage);

        const filteredInventory = inventoryData.filter(p => {
          if (!inventorySearch) return true;
          const q = inventorySearch.toLowerCase();
          return (
            p.product_name?.toLowerCase().includes(q) ||
            p.barcode?.toLowerCase().includes(q) ||
            p.sku?.toLowerCase().includes(q) ||
            p.category_name?.toLowerCase().includes(q)
          );
        });
        const totalPagesInventory = Math.ceil(filteredInventory.length / itemsPerPage);
        const paginatedInventory = filteredInventory.slice((currentPageInventory - 1) * itemsPerPage, currentPageInventory * itemsPerPage);

        const totalPagesCustomer = Math.ceil(customerTrafficData.length / itemsPerPage);
        const paginatedCustomers = customerTrafficData.slice((currentPageCustomer - 1) * itemsPerPage, currentPageCustomer * itemsPerPage);

        const totalPagesMonitoring = Math.ceil(monitoringData.length / itemsPerPage);
        const paginatedMonitoring = monitoringData.slice((currentPageMonitoring - 1) * itemsPerPage, currentPageMonitoring * itemsPerPage);

        return loading ? (
          <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" /></div>
        ) : tab === 'sales' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-bg-card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-text-primary">Daily Sales (Last 30 Days)</h3>
                <ExportPeriodMenu
                  label="Export Sales Report"
                  isOpen={openExportMenu === 'sales'}
                  onToggle={() => setOpenExportMenu(openExportMenu === 'sales' ? null : 'sales')}
                  onClose={() => setOpenExportMenu(null)}
                  exporting={exporting}
                  variant="secondary"
                  customStart={customExportStart}
                  customEnd={customExportEnd}
                  onCustomStartChange={setCustomExportStart}
                  onCustomEndChange={setCustomExportEnd}
                  onExport={(m) => exportSection('sales', m, salesData)}
                  currentCount={salesData.length}
                  todaySubtitle="Today's daily sales summary"
                  allTimeSubtitle="All daily sales records"
                />
              </div>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={salesData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3050" />
                    <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                    <Tooltip
                      contentStyle={{ background: '#1a1f35', border: '1px solid #2a3050', borderRadius: '8px', color: '#f1f5f9', fontSize: '12px' }}
                      formatter={(value: any, name: string) => [fmt(value), (name === 'total_sales' || name === 'Sales') ? 'Total Sales' : 'Net Profit']}
                    />
                    <Bar dataKey="total_sales" name="Sales" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="total_profit" name="Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-bg-card">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-bg-secondary/50">
                  <tr className="text-text-muted">
                    <th className="px-4 py-3 text-left font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Bills</th>
                    <th className="px-4 py-3 text-right font-medium">Sales</th>
                    <th className="px-4 py-3 text-right font-medium">Profit</th>
                    <th className="px-4 py-3 text-right font-medium">Discount</th>
                    <th className="px-4 py-3 text-right font-medium">Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedSales.map((d: any) => (
                    <tr key={d.date} className="border-b border-border/30 hover:bg-bg-hover/50">
                      <td className="px-4 py-3 text-text-primary">{d.date}</td>
                      <td className="px-4 py-3 text-right text-text-muted">{d.total_bills}</td>
                      <td className="px-4 py-3 text-right font-semibold text-success">{fmt(d.total_sales)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-accent">{fmt(d.total_profit)}</td>
                      <td className="px-4 py-3 text-right text-text-muted">{fmt(d.total_discount)}</td>
                      <td className="px-4 py-3 text-right text-text-muted">{fmt(d.total_tax)}</td>
                    </tr>
                  ))}
                  {paginatedSales.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-text-muted">No sales data</td></tr>}
                </tbody>
              </table>
              <Pagination
                currentPage={currentPageSales}
                totalPages={totalPagesSales}
                onPageChange={setCurrentPageSales}
                totalItems={salesData.length}
                itemsPerPage={itemsPerPage}
              />
            </div>
          </div>
        ) : tab === 'bills' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                  <input
                    value={billSearch}
                    onChange={(e) => { setBillSearch(e.target.value); setCurrentPageBills(1); }}
                    placeholder="Search invoice no, customer, cashier..."
                    className="w-full rounded-lg border border-border bg-bg-input py-2 pl-9 pr-4 text-sm text-text-primary placeholder-text-muted"
                  />
                </div>
                <select
                  value={billPaymentFilter}
                  onChange={(e) => { setBillPaymentFilter(e.target.value); setCurrentPageBills(1); }}
                  className="rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text-primary"
                >
                  <option value="">All Payments</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
                <select
                  value={billStatusFilter}
                  onChange={(e) => { setBillStatusFilter(e.target.value); setCurrentPageBills(1); }}
                  className="rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text-primary"
                >
                  <option value="">All Status</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-text-muted">{filteredBills.length} transactions</span>
                <ExportPeriodMenu
                  label="Export Sales History"
                  isOpen={openExportMenu === 'bills'}
                  onToggle={() => setOpenExportMenu(openExportMenu === 'bills' ? null : 'bills')}
                  onClose={() => setOpenExportMenu(null)}
                  exporting={exporting}
                  variant="secondary"
                  customStart={customExportStart}
                  customEnd={customExportEnd}
                  onCustomStartChange={setCustomExportStart}
                  onCustomEndChange={setCustomExportEnd}
                  onExport={(m) => exportSection('bills', m, filteredBills)}
                  currentCount={filteredBills.length}
                  todaySubtitle="Only today's invoices"
                  allTimeSubtitle="All invoices ever recorded"
                />
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-bg-card">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-bg-secondary/50">
                  <tr className="text-text-muted">
                    <th className="px-4 py-3 text-left font-medium">Invoice</th>
                    <th className="px-4 py-3 text-left font-medium">Date &amp; Time</th>
                    <th className="px-4 py-3 text-left font-medium">Cashier</th>
                    <th className="px-4 py-3 text-left font-medium">Customer</th>
                    <th className="px-4 py-3 text-center font-medium">Items</th>
                    <th className="px-4 py-3 text-center font-medium">Payment</th>
                    <th className="px-4 py-3 text-center font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 text-center font-medium w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedBills.map((s: any) => (
                    <tr
                      key={s.id}
                      onClick={() => navigate(`/sales/${s.id}`)}
                      className="border-b border-border/30 transition-colors hover:bg-bg-hover/50 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-sm font-medium text-accent">{s.invoice_no}</td>
                      <td className="px-4 py-3 text-text-muted text-xs">{formatDateTime(s.created_at)}</td>
                      <td className="px-4 py-3 text-text-primary">{s.user_name || 'Admin'}</td>
                      <td className="px-4 py-3 text-text-muted text-xs">{s.customer_name || 'Walk-in'}</td>
                      <td className="px-4 py-3 text-center text-text-muted">{s.items_count}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-block rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent capitalize">{s.payment_method}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium capitalize ${s.status === 'completed' ? 'bg-success/15 text-success' : s.status === 'cancelled' ? 'bg-danger/15 text-danger' : 'bg-warning/15 text-warning'}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-text-primary">
                        {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(s.total)}
                      </td>
                      <td className="px-4 py-3 text-center"><Eye className="h-4 w-4 text-text-muted" /></td>
                    </tr>
                  ))}
                  {paginatedBills.length === 0 && (
                    <tr><td colSpan={9} className="px-4 py-12 text-center text-text-muted"><Receipt className="mx-auto mb-2 h-8 w-8 opacity-30" />No sales history found</td></tr>
                  )}
                </tbody>
              </table>
              <Pagination
                currentPage={currentPageBills}
                totalPages={totalPagesBills}
                onPageChange={setCurrentPageBills}
                totalItems={filteredBills.length}
                itemsPerPage={itemsPerPage}
              />
            </div>
          </div>
        ) : tab === 'products' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-text-muted">{productData.length} products sold</span>
              <ExportPeriodMenu
                label="Export Product Sales"
                isOpen={openExportMenu === 'products'}
                onToggle={() => setOpenExportMenu(openExportMenu === 'products' ? null : 'products')}
                onClose={() => setOpenExportMenu(null)}
                exporting={exporting}
                variant="secondary"
                customStart={customExportStart}
                customEnd={customExportEnd}
                onCustomStartChange={setCustomExportStart}
                onCustomEndChange={setCustomExportEnd}
                onExport={(m) => exportSection('products', m, productData)}
                currentCount={productData.length}
                todaySubtitle="Products sold today"
                allTimeSubtitle="All-time product sales"
              />
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-bg-card">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-bg-secondary/50">
                <tr className="text-text-muted">
                  <th className="px-4 py-3 text-left font-medium">#</th>
                  <th className="px-4 py-3 text-left font-medium">Product</th>
                  <th className="px-4 py-3 text-left font-medium">Barcode</th>
                  <th className="px-4 py-3 text-right font-medium">Units Sold</th>
                  <th className="px-4 py-3 text-right font-medium">Revenue</th>
                  <th className="px-4 py-3 text-right font-medium">Profit</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProducts.map((p: any, i: number) => (
                  <tr key={p.product_id} className="border-b border-border/30 hover:bg-bg-hover/50">
                    <td className="px-4 py-3 text-text-muted">{(currentPageProducts - 1) * itemsPerPage + i + 1}</td>
                    <td className="px-4 py-3 font-medium text-text-primary">{p.product_name}</td>
                    <td className="px-4 py-3 text-text-muted font-mono text-xs">{p.barcode || '-'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-text-primary">{p.total_qty_sold}</td>
                    <td className="px-4 py-3 text-right font-semibold text-success">{fmt(p.total_revenue)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-accent">{fmt(p.total_profit)}</td>
                  </tr>
                ))}
                {paginatedProducts.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-text-muted"><BarChart3 className="mx-auto mb-2 h-8 w-8 opacity-30" />No product sales data</td></tr>}
              </tbody>
            </table>
            <Pagination
              currentPage={currentPageProducts}
              totalPages={totalPagesProducts}
              onPageChange={setCurrentPageProducts}
              totalItems={productData.length}
              itemsPerPage={itemsPerPage}
            />
          </div>
          </div>
        ) : tab === 'inventory' ? (
          <div className="space-y-4">
            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border bg-bg-card p-4">
                <p className="text-xs font-medium text-text-muted uppercase">Total Products</p>
                <p className="mt-1 text-xl font-bold text-text-primary">{inventoryData.length}</p>
                <p className="text-xs text-text-muted mt-0.5">{inventoryData.reduce((acc, p) => acc + (p.stock_qty || 0), 0).toLocaleString('en-IN')} total stock units</p>
              </div>
              <div className="rounded-xl border border-border bg-bg-card p-4">
                <p className="text-xs font-medium text-text-muted uppercase">Stock Cost Value</p>
                <p className="mt-1 text-xl font-bold text-text-primary">{fmt(inventoryData.reduce((acc, p) => acc + (p.stock_cost_value || 0), 0))}</p>
                <p className="text-xs text-text-muted mt-0.5">Based on Buy Price</p>
              </div>
              <div className="rounded-xl border border-border bg-bg-card p-4">
                <p className="text-xs font-medium text-text-muted uppercase">Stock Retail Value</p>
                <p className="mt-1 text-xl font-bold text-success">{fmt(inventoryData.reduce((acc, p) => acc + (p.stock_retail_value || 0), 0))}</p>
                <p className="text-xs text-text-muted mt-0.5">Based on Sell Price</p>
              </div>
              <div className="rounded-xl border border-border bg-bg-card p-4">
                <p className="text-xs font-medium text-text-muted uppercase">Expected Profit</p>
                <p className="mt-1 text-xl font-bold text-accent">{fmt(inventoryData.reduce((acc, p) => acc + ((p.stock_retail_value || 0) - (p.stock_cost_value || 0)), 0))}</p>
                <p className="text-xs text-text-muted mt-0.5">Projected Gross Margin</p>
              </div>
            </div>

            {/* Search filter */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="relative flex-1 min-w-[240px] max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
                <input
                  type="text"
                  placeholder="Search products by name, barcode, sku, category..."
                  value={inventorySearch}
                  onChange={(e) => {
                    setInventorySearch(e.target.value);
                    setCurrentPageInventory(1);
                  }}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-border bg-bg-input text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>
              <div className="flex items-center gap-3">
                <p className="text-xs text-text-muted">
                  Showing {filteredInventory.length} of {inventoryData.length} products
                </p>
                <ExportPeriodMenu
                  label="Export Products"
                  isOpen={openExportMenu === 'inventory'}
                  onToggle={() => setOpenExportMenu(openExportMenu === 'inventory' ? null : 'inventory')}
                  onClose={() => setOpenExportMenu(null)}
                  exporting={exporting}
                  variant="secondary"
                  customStart={customExportStart}
                  customEnd={customExportEnd}
                  onCustomStartChange={setCustomExportStart}
                  onCustomEndChange={setCustomExportEnd}
                  onExport={(m) => exportSection('inventory', m, filteredInventory)}
                  currentCount={filteredInventory.length}
                  todaySubtitle="Products & today's activity"
                  allTimeSubtitle="All products in inventory"
                />
              </div>
            </div>

            {/* Inventory & Sales Table */}
            <div className="overflow-x-auto rounded-xl border border-border bg-bg-card">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-bg-secondary/50">
                  <tr className="text-text-muted text-xs">
                    <th className="px-3 py-3 text-left font-medium">#</th>
                    <th className="px-3 py-3 text-left font-medium">Product Name</th>
                    <th className="px-3 py-3 text-left font-medium">Barcode / SKU</th>
                    <th className="px-3 py-3 text-left font-medium">Category</th>
                    <th className="px-3 py-3 text-right font-medium">Stock</th>
                    <th className="px-3 py-3 text-right font-medium">Buy Price</th>
                    <th className="px-3 py-3 text-right font-medium">Sell Price</th>
                    <th className="px-3 py-3 text-right font-medium">Margin</th>
                    <th className="px-3 py-3 text-right font-medium">Cost Val</th>
                    <th className="px-3 py-3 text-right font-medium">Retail Val</th>
                    <th className="px-3 py-3 text-right font-medium">Sold</th>
                    <th className="px-3 py-3 text-right font-medium">Revenue</th>
                    <th className="px-3 py-3 text-right font-medium">Profit</th>
                    <th className="px-3 py-3 text-center font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedInventory.map((p: any, i: number) => (
                    <tr key={p.product_id} className="border-b border-border/30 hover:bg-bg-hover/50">
                      <td className="px-3 py-2.5 text-text-muted text-xs">{(currentPageInventory - 1) * itemsPerPage + i + 1}</td>
                      <td className="px-3 py-2.5 font-medium text-text-primary max-w-[200px] truncate" title={p.product_name}>{p.product_name}</td>
                      <td className="px-3 py-2.5 text-text-muted font-mono text-xs">
                        <div>{p.barcode || '-'}</div>
                        {p.sku && <div className="text-[10px] text-text-muted/70">{p.sku}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-text-muted text-xs">{p.category_name}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">
                        <span className={p.stock_qty <= 0 ? 'text-danger' : p.stock_qty <= 5 ? 'text-amber-500' : 'text-text-primary'}>
                          {p.stock_qty} <span className="text-[10px] text-text-muted font-normal">{p.unit}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-text-muted">{fmt(p.purchase_price)}</td>
                      <td className="px-3 py-2.5 text-right font-medium text-text-primary">{fmt(p.selling_price)}</td>
                      <td className="px-3 py-2.5 text-right font-medium text-emerald-500 text-xs">{p.margin_pct}%</td>
                      <td className="px-3 py-2.5 text-right text-text-muted text-xs">{fmt(p.stock_cost_value)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-text-primary text-xs">{fmt(p.stock_retail_value)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-text-primary">{p.units_sold}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-success">{fmt(p.revenue)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-accent">{fmt(p.profit)}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${p.status === 'active' ? 'bg-success/10 text-success' : 'bg-text-muted/10 text-text-muted'}`}>
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {paginatedInventory.length === 0 && (
                    <tr>
                      <td colSpan={14} className="px-4 py-12 text-center text-text-muted">
                        <BarChart3 className="mx-auto mb-2 h-8 w-8 opacity-30" />
                        No product inventory data found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <Pagination
                currentPage={currentPageInventory}
                totalPages={totalPagesInventory}
                onPageChange={setCurrentPageInventory}
                totalItems={filteredInventory.length}
                itemsPerPage={itemsPerPage}
              />
            </div>
          </div>
        ) : tab === 'monitoring' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-4">
                <select value={monitoringPeriod} onChange={(e) => setMonitoringPeriod(e.target.value as any)} className="rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text-primary">
                  <option value="daily">Daily</option>
                  <option value="monthly">Monthly</option>
                </select>
                <select value={monitoringGroup} onChange={(e) => setMonitoringGroup(e.target.value as any)} className="rounded-lg border border-border bg-bg-input px-3 py-2 text-sm text-text-primary">
                  <option value="overall">Overall Business</option>
                  <option value="product">By Product</option>
                </select>
              </div>
              <ExportPeriodMenu
                label="Export Monitoring"
                isOpen={openExportMenu === 'monitoring'}
                onToggle={() => setOpenExportMenu(openExportMenu === 'monitoring' ? null : 'monitoring')}
                onClose={() => setOpenExportMenu(null)}
                exporting={exporting}
                variant="secondary"
                customStart={customExportStart}
                customEnd={customExportEnd}
                onCustomStartChange={setCustomExportStart}
                onCustomEndChange={setCustomExportEnd}
                onExport={(m) => exportSection('monitoring', m, monitoringData)}
                currentCount={monitoringData.length}
                todaySubtitle="Today's monitoring breakdown"
                allTimeSubtitle="All monitoring records"
              />
            </div>

            <div className="rounded-xl border border-border bg-bg-card p-5">
              <h3 className="mb-4 text-sm font-semibold text-text-primary">
                {monitoringPeriod === 'daily' ? 'Daily' : 'Monthly'} {monitoringGroup === 'overall' ? 'Overall Trends' : 'Product Trends'}
              </h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monitoringData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3050" />
                    <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                    <Tooltip contentStyle={{ background: '#1a1f35', border: '1px solid #2a3050', borderRadius: '8px', color: '#f1f5f9', fontSize: '12px' }} formatter={(value: any, name: string) => [fmt(value), name]} />
                    {monitoringGroup === 'overall' ? (
                      <>
                        <Bar dataKey="total_sales" name="Sales" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="total_profit" name="Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </>
                    ) : (
                      <>
                        <Bar dataKey="revenue" name="Revenue" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="profit" name="Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-bg-card">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-bg-secondary/50">
                  <tr className="text-text-muted">
                    <th className="px-4 py-3 text-left font-medium">Date</th>
                    {monitoringGroup === 'product' && <th className="px-4 py-3 text-left font-medium">Product Name</th>}
                    {monitoringGroup === 'overall' && <th className="px-4 py-3 text-right font-medium">Bills</th>}
                    {monitoringGroup === 'product' && <th className="px-4 py-3 text-right font-medium">Units Sold</th>}
                    <th className="px-4 py-3 text-right font-medium">{monitoringGroup === 'overall' ? 'Total Sales' : 'Revenue'}</th>
                    <th className="px-4 py-3 text-right font-medium">Profit</th>
                    <th className="px-4 py-3 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedMonitoring.map((d: any, i: number) => (
                    <tr key={i} className="border-b border-border/30 hover:bg-bg-hover/50 cursor-pointer transition-colors" onClick={() => openMonitoringDetail(d)}>
                      <td className="px-4 py-3 text-text-primary">{d.date}</td>
                      {monitoringGroup === 'product' && <td className="px-4 py-3 text-text-primary">{d.product_name}</td>}
                      {monitoringGroup === 'overall' && <td className="px-4 py-3 text-right text-text-muted">{d.total_bills}</td>}
                      {monitoringGroup === 'product' && <td className="px-4 py-3 text-right text-text-muted">{d.qty_sold}</td>}
                      <td className="px-4 py-3 text-right font-semibold text-success">{fmt(monitoringGroup === 'overall' ? d.total_sales : d.revenue)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-accent">{fmt(monitoringGroup === 'overall' ? d.total_profit : d.profit)}</td>
                      <td className="px-4 py-3 text-center"><ChevronRight className="h-4 w-4 text-text-muted" /></td>
                    </tr>
                  ))}
                  {paginatedMonitoring.length === 0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-text-muted">No monitoring data</td></tr>}
                </tbody>
              </table>
              <Pagination
                currentPage={currentPageMonitoring}
                totalPages={totalPagesMonitoring}
                onPageChange={setCurrentPageMonitoring}
                totalItems={monitoringData.length}
                itemsPerPage={itemsPerPage}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-text-muted">{customerTrafficData.length} customers</span>
              <ExportPeriodMenu
                label="Export Customer Traffic"
                isOpen={openExportMenu === 'customers'}
                onToggle={() => setOpenExportMenu(openExportMenu === 'customers' ? null : 'customers')}
                onClose={() => setOpenExportMenu(null)}
                exporting={exporting}
                variant="secondary"
                customStart={customExportStart}
                customEnd={customExportEnd}
                onCustomStartChange={setCustomExportStart}
                onCustomEndChange={setCustomExportEnd}
                onExport={(m) => exportSection('customers', m, customerTrafficData)}
                currentCount={customerTrafficData.length}
                todaySubtitle="Customers who visited today"
                allTimeSubtitle="All customer traffic records"
              />
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-bg-card">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-bg-secondary/50">
                <tr className="text-text-muted">
                  <th className="px-4 py-3 text-left font-medium">#</th>
                  <th className="px-4 py-3 text-left font-medium">Customer Name</th>
                  <th className="px-4 py-3 text-left font-medium">Phone</th>
                  <th className="px-4 py-3 text-right font-medium">Total Visits</th>
                  <th className="px-4 py-3 text-right font-medium">Total Spent</th>
                  <th className="px-4 py-3 text-right font-medium">Last Visit</th>
                  <th className="px-4 py-3 w-8"></th>
                </tr>
              </thead>
              <tbody>
                {paginatedCustomers.map((c: any, i: number) => (
                  <tr
                    key={c.customer_phone}
                    className="border-b border-border/30 hover:bg-bg-hover/50 cursor-pointer transition-colors"
                    onClick={() => openCustomerDetail(c)}
                  >
                    <td className="px-4 py-3 text-text-muted">{(currentPageCustomer - 1) * itemsPerPage + i + 1}</td>
                    <td className="px-4 py-3 font-medium text-accent hover:underline">{c.customer_name || 'Unknown'}</td>
                    <td className="px-4 py-3 text-text-muted font-mono">{c.customer_phone}</td>
                    <td className="px-4 py-3 text-right font-semibold text-text-primary">{c.total_visits}</td>
                    <td className="px-4 py-3 text-right font-semibold text-success">{fmt(c.total_spent)}</td>
                    <td className="px-4 py-3 text-right text-text-muted text-xs">
                      {c.last_visit ? formatDateTime(c.last_visit) : '-'}
                    </td>
                    <td className="px-4 py-3 text-center"><ChevronRight className="h-4 w-4 text-text-muted" /></td>
                  </tr>
                ))}
                {paginatedCustomers.length === 0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-text-muted"><BarChart3 className="mx-auto mb-2 h-8 w-8 opacity-30" />No customer traffic data</td></tr>}
              </tbody>
            </table>
            <Pagination
              currentPage={currentPageCustomer}
              totalPages={totalPagesCustomer}
              onPageChange={setCurrentPageCustomer}
              totalItems={customerTrafficData.length}
              itemsPerPage={itemsPerPage}
            />
          </div>
          </div>
        );
      })()}

      {/* Customer Detail Drawer */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => { setSelectedCustomer(null); setCustomerDetail(null); }} />
          <div className="relative w-full max-w-md h-full bg-bg-card border-l border-border flex flex-col shadow-2xl overflow-hidden animate-slide-in">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div>
                <h2 className="text-lg font-bold text-text-primary">{selectedCustomer.customer_name || 'Unknown'}</h2>
                <p className="text-xs text-text-muted">Customer Profile</p>
              </div>
              <button onClick={() => { setSelectedCustomer(null); setCustomerDetail(null); }} className="rounded-lg p-2 text-text-muted hover:text-text-primary hover:bg-bg-hover">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {loadingDetail ? (
                <div className="flex h-40 items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                </div>
              ) : customerDetail ? (
                <>
                  {/* Contact Info */}
                  <div className="rounded-xl border border-border bg-bg-secondary/30 p-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Contact Info</p>
                    <div className="flex items-center gap-3 text-sm">
                      <Phone className="h-4 w-4 text-accent shrink-0" />
                      <span className="text-text-primary font-mono">{customerDetail.phone}</span>
                    </div>
                    {customerDetail.place && (
                      <div className="flex items-center gap-3 text-sm">
                        <MapPin className="h-4 w-4 text-accent shrink-0" />
                        <span className="text-text-primary">{customerDetail.place}</span>
                      </div>
                    )}
                    {customerDetail.email && (
                      <div className="flex items-center gap-3 text-sm">
                        <Mail className="h-4 w-4 text-accent shrink-0" />
                        <span className="text-text-primary">{customerDetail.email}</span>
                      </div>
                    )}
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-border bg-bg-secondary/30 p-4 text-center">
                      <p className="text-2xl font-bold text-accent">{customerDetail.total_visits}</p>
                      <p className="text-xs text-text-muted mt-1">Total Visits</p>
                    </div>
                    <div className="rounded-xl border border-border bg-bg-secondary/30 p-4 text-center">
                      <p className="text-xl font-bold text-success">{fmt(customerDetail.total_spent)}</p>
                      <p className="text-xs text-text-muted mt-1">Total Spent</p>
                    </div>
                  </div>

                  {/* Purchase History */}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3 flex items-center gap-2">
                      <ShoppingBag className="h-3.5 w-3.5" /> Purchase History
                    </p>
                    <div className="space-y-3">
                      {customerDetail.purchases.map((p: any) => (
                        <div key={p.id} className="rounded-xl border border-border bg-bg-secondary/20 p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-sm font-semibold text-accent">{p.invoice_no}</span>
                            <span className="text-sm font-bold text-text-primary">{fmt(p.total)}</span>
                          </div>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs text-text-muted">{formatDateTime(p.created_at)}</span>
                            <span className="inline-block rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent capitalize">{p.payment_method}</span>
                          </div>
                          <div className="space-y-1">
                            {p.items.map((item: any, idx: number) => (
                              <div key={idx} className="flex items-center justify-between text-xs">
                                <span className="text-text-secondary">{item.product_name} × {item.quantity}</span>
                                <span className="text-text-muted">{fmt(item.subtotal)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-text-muted text-center py-8">Failed to load customer details.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Monitoring Detail Drawer */}
      {selectedMonitoringRow && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => { setSelectedMonitoringRow(null); setMonitoringDetailData(null); }} />
          <div className="relative w-full max-w-2xl h-full bg-bg-card border-l border-border flex flex-col shadow-2xl overflow-hidden animate-slide-in">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div>
                <h2 className="text-lg font-bold text-text-primary">
                  {monitoringGroup === 'overall' ? 'Product Sales Breakdown' : 'Itemized Sales Breakdown'}
                </h2>
                <p className="text-xs text-text-muted">
                  {monitoringGroup === 'overall' ? `For ${selectedMonitoringRow.date}` : `${selectedMonitoringRow.product_name} - ${selectedMonitoringRow.date}`}
                </p>
              </div>
              <button onClick={() => { setSelectedMonitoringRow(null); setMonitoringDetailData(null); }} className="rounded-lg p-2 text-text-muted hover:text-text-primary hover:bg-bg-hover">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {loadingMonitoringDetail ? (
                <div className="flex h-40 items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                </div>
              ) : monitoringDetailData && monitoringDetailData.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-border bg-bg-card">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border bg-bg-secondary/50">
                      <tr className="text-text-muted">
                        {monitoringGroup === 'overall' ? (
                          <>
                            <th className="px-4 py-3 text-left font-medium">Product Name</th>
                            <th className="px-4 py-3 text-right font-medium">Qty</th>
                            <th className="px-4 py-3 text-right font-medium">Revenue</th>
                            <th className="px-4 py-3 text-right font-medium">Profit</th>
                          </>
                        ) : (
                          <>
                            <th className="px-4 py-3 text-left font-medium">Time</th>
                            <th className="px-4 py-3 text-left font-medium">Invoice No</th>
                            <th className="px-4 py-3 text-right font-medium">Qty</th>
                            <th className="px-4 py-3 text-right font-medium">Price</th>
                            <th className="px-4 py-3 text-right font-medium">Total</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {monitoringDetailData.map((row: any, idx: number) => (
                        <tr key={idx} className="border-b border-border/30 hover:bg-bg-hover/50">
                          {monitoringGroup === 'overall' ? (
                            <>
                              <td className="px-4 py-3 text-text-primary font-medium">{row.product_name}</td>
                              <td className="px-4 py-3 text-right text-text-muted">{row.total_qty_sold}</td>
                              <td className="px-4 py-3 text-right font-semibold text-success">{fmt(row.total_revenue)}</td>
                              <td className="px-4 py-3 text-right font-semibold text-accent">{fmt(row.total_profit)}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-4 py-3 text-text-primary">{row.date?.split(' ')[1] || row.date}</td>
                              <td className="px-4 py-3 text-text-muted font-mono">{row.invoice_no}</td>
                              <td className="px-4 py-3 text-right text-text-muted">{row.quantity}</td>
                              <td className="px-4 py-3 text-right text-text-muted">{fmt(row.price)}</td>
                              <td className="px-4 py-3 text-right font-semibold text-success">{fmt(row.total)}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-text-muted text-center py-8">No detailed data found for this selection.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

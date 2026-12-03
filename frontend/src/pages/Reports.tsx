import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { BarChart3, X, Phone, MapPin, Mail, ShoppingBag, ChevronRight, FileSpreadsheet, Search, ChevronDown, Calendar } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import Pagination from '../components/Pagination';
import { formatDateTime } from '../utils/date';

export default function Reports() {
  const [tab, setTab] = useState<'sales' | 'products' | 'inventory' | 'customers' | 'monitoring'>('sales');
  const [salesData, setSalesData] = useState<any[]>([]);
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
  const [showWorkbookMenu, setShowWorkbookMenu] = useState(false);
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

  const [currentPageSales, setCurrentPageSales] = useState(1);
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

        const [salesRes, productRes, itemizedRes, customerRes, monitoringRes, inventoryRes] = await Promise.all([
          api.get('/reports/sales-by-date', { params }),
          api.get('/reports/product-sales', { params }),
          api.get('/reports/itemized-sales', { params }),
          api.get('/reports/customer-traffic', { params }),
          api.get('/reports/monitoring', { params: { ...params, period: monitoringPeriod, group_by: monitoringGroup } }),
          api.get('/reports/product-inventory', { params })
        ]);
        setSalesData(salesRes.data);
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

  const exportToExcel = async (mode: 'current' | 'today' | 'month' = 'current') => {
    setShowWorkbookMenu(false);
    setExporting(true);
    try {
      let expItemized = itemizedData;
      let expSales = salesData;
      let expProducts = productData;
      let expCustomers = customerTrafficData;
      let expMonitoring = monitoringData;
      let expInventory = inventoryData;
      let filenamePrefix = 'Business_Report';

      if (mode === 'today' || mode === 'month') {
        const now = new Date();
        const tStr = getLocalDateStr(now);
        const sStr = mode === 'today' ? tStr : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        const params = {
          start_date: `${sStr}T00:00:00`,
          end_date: `${tStr}T23:59:59`,
        };
        const [salesRes, productRes, itemizedRes, customerRes, monitoringRes, inventoryRes] = await Promise.all([
          api.get('/reports/sales-by-date', { params }),
          api.get('/reports/product-sales', { params }),
          api.get('/reports/itemized-sales', { params }),
          api.get('/reports/customer-traffic', { params }),
          api.get('/reports/monitoring', { params: { ...params, period: monitoringPeriod, group_by: monitoringGroup } }),
          api.get('/reports/product-inventory', { params }),
        ]);
        expSales = salesRes.data;
        expProducts = productRes.data;
        expItemized = itemizedRes.data;
        expCustomers = customerRes.data;
        expMonitoring = monitoringRes.data;
        expInventory = inventoryRes.data;
        filenamePrefix = mode === 'today' ? `Today_Sales_Report_${tStr}` : `Monthly_Sales_Report_${tStr.slice(0, 7)}`;
      } else {
        filenamePrefix = startDate && endDate ? `Business_Report_${startDate}_to_${endDate}` : `Business_Report_${getLocalDateStr()}`;
      }

      const workbook = new ExcelJS.Workbook();

      // --- Sheet 1: Detailed Itemized Sales ---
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

      const rowsItemized = expItemized.map((d: any) => [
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

      // --- Sheet 2: Daily Sales ---
      const wsSales = workbook.addWorksheet('Daily Sales Summary');
      wsSales.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Bills Count', key: 'bills', width: 15, style: { numFmt: '#,##0' } },
        { header: 'Total Sales', key: 'sales', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Discount', key: 'discount', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Tax', key: 'tax', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
      ];

      const rowsSales = expSales.map((d: any) => [d.date, d.total_bills, d.total_sales, d.total_discount, d.total_tax, d.total_profit]);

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

      // --- Sheet 2: Product Sales ---
      const wsProd = workbook.addWorksheet('Product Sales');
      wsProd.columns = [
        { header: 'Rank', key: 'rank', width: 10, style: { numFmt: '#,##0' } },
        { header: 'Product Name', key: 'product', width: 40 },
        { header: 'Barcode', key: 'barcode', width: 20 },
        { header: 'Units Sold', key: 'units', width: 15, style: { numFmt: '#,##0' } },
        { header: 'Total Revenue', key: 'revenue', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Total Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
      ];

      const rowsProd = expProducts.map((p: any, i: number) => [i + 1, p.product_name || '-', p.barcode || '-', p.total_qty_sold, p.total_revenue, p.total_profit]);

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

      // --- Sheet 4: Customer Traffic ---
      const wsCustomer = workbook.addWorksheet('Customer Traffic');
      wsCustomer.columns = [
        { header: 'Rank', key: 'rank', width: 10, style: { numFmt: '#,##0' } },
        { header: 'Customer Name', key: 'name', width: 30 },
        { header: 'Phone', key: 'phone', width: 20 },
        { header: 'Total Visits', key: 'visits', width: 15, style: { numFmt: '#,##0' } },
        { header: 'Total Spent', key: 'spent', width: 20, style: { numFmt: '₹#,##0.00' } },
        { header: 'Last Visit', key: 'last_visit', width: 25 },
      ];

      const rowsCustomer = expCustomers.map((c: any, i: number) => [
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

      // --- Sheet 5: Monitoring Data ---
      if (expMonitoring && expMonitoring.length > 0) {
        const wsMonitoring = workbook.addWorksheet('Monitoring Data');
        if (monitoringGroup === 'overall') {
          wsMonitoring.columns = [
            { header: 'Date', key: 'date', width: 15 },
            { header: 'Bills Count', key: 'bills', width: 15, style: { numFmt: '#,##0' } },
            { header: 'Total Sales', key: 'sales', width: 20, style: { numFmt: '₹#,##0.00' } },
            { header: 'Total Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
          ];

          const rowsMonitoring = expMonitoring.map((d: any) => [d.date, d.total_bills, d.total_sales, d.total_profit]);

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
            rows: rowsMonitoring,
          });
        } else {
          wsMonitoring.columns = [
            { header: 'Date', key: 'date', width: 15 },
            { header: 'Product Name', key: 'product', width: 40 },
            { header: 'Units Sold', key: 'qty', width: 15, style: { numFmt: '#,##0' } },
            { header: 'Revenue', key: 'revenue', width: 20, style: { numFmt: '₹#,##0.00' } },
            { header: 'Profit', key: 'profit', width: 20, style: { numFmt: '₹#,##0.00' } },
          ];

          const rowsMonitoring = expMonitoring.map((d: any) => [d.date, d.product_name, d.qty_sold, d.revenue, d.profit]);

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
            rows: rowsMonitoring,
          });
        }
        wsMonitoring.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      }

      // --- Sheet 6: Overall Product Inventory & Performance ---
      const wsInventory = workbook.addWorksheet('Overall Product Inventory');
      wsInventory.columns = [
        { header: 'Product Name', key: 'product_name', width: 32 },
        { header: 'Barcode', key: 'barcode', width: 18 },
        { header: 'SKU', key: 'sku', width: 16 },
        { header: 'Category', key: 'category_name', width: 22 },
        { header: 'Stock Qty', key: 'stock_qty', width: 12, style: { numFmt: '#,##0' } },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Buy Price', key: 'purchase_price', width: 15, style: { numFmt: '₹#,##0.00' } },
        { header: 'Sell Price', key: 'selling_price', width: 15, style: { numFmt: '₹#,##0.00' } },
        { header: 'Margin %', key: 'margin_pct', width: 12, style: { numFmt: '0.0"%"' } },
        { header: 'Cost Value', key: 'stock_cost_value', width: 18, style: { numFmt: '₹#,##0.00' } },
        { header: 'Retail Value', key: 'stock_retail_value', width: 18, style: { numFmt: '₹#,##0.00' } },
        { header: 'Units Sold', key: 'units_sold', width: 14, style: { numFmt: '#,##0' } },
        { header: 'Revenue', key: 'revenue', width: 16, style: { numFmt: '₹#,##0.00' } },
        { header: 'Profit', key: 'profit', width: 16, style: { numFmt: '₹#,##0.00' } },
        { header: 'Status', key: 'status', width: 12 },
      ];

      const rowsInventory = expInventory.map((d: any) => [
        d.product_name,
        d.barcode || '-',
        d.sku || '-',
        d.category_name,
        d.stock_qty,
        d.unit,
        d.purchase_price,
        d.selling_price,
        d.margin_pct,
        d.stock_cost_value,
        d.stock_retail_value,
        d.units_sold,
        d.revenue,
        d.profit,
        (d.status || 'ACTIVE').toUpperCase(),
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
        wsInventory.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = `${filenamePrefix}.xlsx`;

      // @ts-ignore
      if (window.pywebview && window.pywebview.api && window.pywebview.api.save_excel) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        // Process in chunks to avoid max call stack size exceeded on large files
        for (let i = 0; i < bytes.byteLength; i += 8192) {
          binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 8192)));
        }
        const base64 = btoa(binary);

        // @ts-ignore
        const saved = await window.pywebview.api.save_excel(base64, filename);
        if (saved) {
          toast.success('Excel workbook saved successfully!');
        }
      } else {
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(blob, filename);
        toast.success('Excel workbook downloaded!');
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Export failed: ' + (err.message || 'Unknown error'));
    } finally {
      setExporting(false);
    }
  };

  const exportToCSV = async () => {
    try {
      if (!inventoryData || inventoryData.length === 0) {
        toast.error('No inventory data to export');
        return;
      }

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'MOIRA LUXE';
      workbook.created = new Date();

      const ws = workbook.addWorksheet('Product Inventory', {
        views: [{ showGridLines: true }]
      });

      // Columns with generous auto-widths and currency formatting matching professional table styling
      ws.columns = [
        { header: 'Product Name', key: 'product_name', width: 34 },
        { header: 'Barcode', key: 'barcode', width: 18 },
        { header: 'SKU', key: 'sku', width: 16 },
        { header: 'Category', key: 'category_name', width: 22 },
        { header: 'Stock Qty', key: 'stock_qty', width: 14, style: { numFmt: '#,##0' } },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Buy Price', key: 'purchase_price', width: 16, style: { numFmt: '₹#,##0.00' } },
        { header: 'Sell Price', key: 'selling_price', width: 16, style: { numFmt: '₹#,##0.00' } },
        { header: 'Margin %', key: 'margin_pct', width: 14, style: { numFmt: '0.00"%"' } },
        { header: 'Stock Cost Value', key: 'stock_cost_value', width: 18, style: { numFmt: '₹#,##0.00' } },
        { header: 'Stock Retail Value', key: 'stock_retail_value', width: 18, style: { numFmt: '₹#,##0.00' } },
        { header: 'Units Sold', key: 'units_sold', width: 14, style: { numFmt: '#,##0' } },
        { header: 'Sales Revenue', key: 'revenue', width: 18, style: { numFmt: '₹#,##0.00' } },
        { header: 'Sales Profit', key: 'profit', width: 18, style: { numFmt: '₹#,##0.00' } },
        { header: 'Status', key: 'status', width: 12 },
      ];

      const rows = inventoryData.map(d => [
        d.product_name,
        d.barcode || '-',
        d.sku || '-',
        d.category_name,
        d.stock_qty,
        d.unit,
        d.purchase_price,
        d.selling_price,
        d.margin_pct,
        d.stock_cost_value,
        d.stock_retail_value,
        d.units_sold,
        d.revenue,
        d.profit,
        (d.status || 'ACTIVE').toUpperCase(),
      ]);

      // Green table theme TableStyleMedium7 with zebra striping, filter arrows and totals row
      ws.addTable({
        name: 'ProductInventoryTable',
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
          { name: 'Stock Cost Value', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Stock Retail Value', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Units Sold', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Sales Revenue', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Sales Profit', filterButton: true, totalsRowFunction: 'sum' },
          { name: 'Status', filterButton: true },
        ],
        rows: rows,
      });

      // Style Header: bold white text
      const headerRow = ws.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.height = 24;

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = `Product_Inventory_Report_${new Date().toISOString().split('T')[0]}.xlsx`;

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
          toast.success('Product Report saved successfully!');
        }
      } else {
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(blob, filename);
        toast.success('Product Report downloaded!');
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Export failed: ' + (err.message || 'Unknown error'));
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Reports</h1>
        <p className="text-sm text-text-muted">Business analytics and insights</p>
      </div>

      <div className="flex justify-between items-center flex-wrap gap-3">
        <div className="flex gap-1 rounded-xl border border-border bg-bg-card p-1">
          <button onClick={() => setTab('sales')} className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === 'sales' ? 'bg-accent text-white shadow' : 'text-text-muted hover:text-text-primary'}`}>Sales Report</button>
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
          <button
            onClick={exportToCSV}
            disabled={loading || exporting}
            title="Export full product inventory report with professional green table styling (.xlsx)"
            className="flex items-center gap-2 rounded-lg border border-border bg-bg-card px-3.5 py-2 text-sm font-medium text-text-primary transition-all hover:border-emerald-500 hover:text-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" /> Export Products
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowWorkbookMenu((prev) => !prev)}
              disabled={loading || exporting}
              title="Export Today's Sale, This Month's Sale, or Full Workbook (.xlsx)"
              className="flex items-center gap-2 rounded-lg border border-border bg-accent text-white px-4 py-2 text-sm font-medium transition-all hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exporting ? 'Exporting...' : 'Full Workbook'}
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </button>
            {showWorkbookMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowWorkbookMenu(false)} />
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-bg-card p-1.5 shadow-xl z-50">
                  <button
                    type="button"
                    onClick={() => exportToExcel('today')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
                  >
                    <Calendar className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div>
                      <div>Today&apos;s Sale Workbook</div>
                      <div className="text-[10px] font-normal text-text-muted">Only today&apos;s bills, items &amp; profit</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportToExcel('month')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
                  >
                    <Calendar className="h-4 w-4 text-indigo-400 shrink-0" />
                    <div>
                      <div>This Month&apos;s Sale Workbook</div>
                      <div className="text-[10px] font-normal text-text-muted">1st of month to today</div>
                    </div>
                  </button>
                  <div className="my-1 border-t border-border/60" />
                  <button
                    type="button"
                    onClick={() => exportToExcel('current')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-text-primary hover:bg-bg-hover transition-colors"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-accent shrink-0" />
                    <div>
                      <div>{startDate || endDate ? 'Selected Range Workbook' : 'Full Workbook (All Time)'}</div>
                      <div className="text-[10px] font-normal text-text-muted">Matches current date filter</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {(() => {
        const totalPagesSales = Math.ceil(salesData.length / itemsPerPage);
        const paginatedSales = salesData.slice((currentPageSales - 1) * itemsPerPage, currentPageSales * itemsPerPage);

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
              <h3 className="mb-4 text-sm font-semibold text-text-primary">Daily Sales (Last 30 Days)</h3>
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
        ) : tab === 'products' ? (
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
              <p className="text-xs text-text-muted">
                Showing {filteredInventory.length} of {inventoryData.length} products
              </p>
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

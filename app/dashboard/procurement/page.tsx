// app/dashboard/procurement/page.tsx
'use client';

import React, { useState } from 'react';
import { 
  ClipboardList, 
  Plus, 
  Search, 
  Truck, 
  CheckCircle2, 
  Clock, 
  DollarSign, 
  X,
  FileCheck,
  Building,
  ArrowRight
} from 'lucide-react';

interface PurchaseOrder {
  id: string;
  vendor: string;
  orderDate: string;
  deliveryDate: string;
  itemsSummary: string;
  warehouse: string;
  amount: number;
  status: 'Draft' | 'Approved' | 'Shipped' | 'Received';
}

const initialPOs: PurchaseOrder[] = [
  { id: 'PO-2026-101', vendor: 'Silicon Micro Corp', orderDate: '2026-05-01', deliveryDate: '2026-05-10', itemsSummary: 'ARM Processor Chips 3.2GHz (x500)', warehouse: 'Central Distribution Hub', amount: 45000.00, status: 'Approved' },
  { id: 'PO-2026-102', vendor: 'Global Logistics Supply', orderDate: '2026-04-28', deliveryDate: '2026-05-04', itemsSummary: 'Reinforced Shipping Cartons (x2000)', warehouse: 'West Coast Transit', amount: 6200.00, status: 'Shipped' },
  { id: 'PO-2026-103', vendor: 'Apex Metals & Alloys', orderDate: '2026-04-25', deliveryDate: '2026-05-02', itemsSummary: 'CNC Aluminum Billet 6061-T6 (x80)', warehouse: 'Central Distribution Hub', amount: 18900.00, status: 'Received' },
  { id: 'PO-2026-104', vendor: 'Omni Pack Solutions', orderDate: '2026-05-03', deliveryDate: '2026-05-15', itemsSummary: 'Biodegradable Bubble Wrap 500m', warehouse: 'EU Logistics Center', amount: 2400.00, status: 'Draft' },
];

export default function ProcurementPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>(initialPOs);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  
  // Modal for new PO
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    vendor: 'Silicon Micro Corp',
    deliveryDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    itemsSummary: '',
    warehouse: 'Central Distribution Hub',
    amount: '',
  });

  const totalCommittedSpend = orders.reduce((sum, o) => sum + o.amount, 0);

  const filteredOrders = orders.filter(o => {
    const matchStatus = filterStatus === 'All' || o.status === filterStatus;
    const matchSearch = o.vendor.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.itemsSummary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchStatus && matchSearch;
  });

  const handleCreatePO = (e: React.FormEvent) => {
    e.preventDefault();
    const newPO: PurchaseOrder = {
      id: `PO-2026-10${orders.length + 5}`,
      vendor: formData.vendor,
      orderDate: new Date().toISOString().split('T')[0],
      deliveryDate: formData.deliveryDate,
      itemsSummary: formData.itemsSummary || 'General Stock Replenishment',
      warehouse: formData.warehouse,
      amount: parseFloat(formData.amount) || 1000,
      status: 'Draft',
    };

    setOrders([newPO, ...orders]);
    setIsModalOpen(false);
    setFormData({
      vendor: 'Silicon Micro Corp',
      deliveryDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      itemsSummary: '',
      warehouse: 'Central Distribution Hub',
      amount: '',
    });
  };

  const handleAdvanceStatus = (id: string) => {
    setOrders(orders.map(o => {
      if (o.id === id) {
        if (o.status === 'Draft') return { ...o, status: 'Approved' };
        if (o.status === 'Approved') return { ...o, status: 'Shipped' };
        if (o.status === 'Shipped') return { ...o, status: 'Received' };
      }
      return o;
    }));
  };

  return (
    <div className="space-y-8 fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-white tracking-tight">Procurement & Purchase Orders</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20">
              Supply Chain
            </span>
          </div>
          <p className="text-zinc-400 text-sm mt-1">
            Vendor purchase requisitions, automated PO generation, goods receiving & 3-way matching.
          </p>
        </div>

        <button 
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-medium shadow-[0_0_15px_rgba(59,130,246,0.3)] flex items-center gap-2 transition-all"
        >
          <Plus size={16} /> Create Purchase Order
        </button>
      </div>

      {/* Procurement Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Total Purchase Commitments</span>
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
              <DollarSign size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">${totalCommittedSpend.toLocaleString('en-US', { minimumFractionDigits: 2 })}</h3>
          <p className="text-xs text-zinc-500 mt-1">Active vendor orders</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Pending Goods Receipt</span>
            <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
              <Truck size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">
            {orders.filter(o => o.status === 'Approved' || o.status === 'Shipped').length} POs
          </h3>
          <p className="text-xs text-amber-400 mt-1">En route to warehouses</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Vendor Fulfillment Rate</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <FileCheck size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">96.8%</h3>
          <p className="text-xs text-emerald-400 mt-1">On-time delivery average</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">3-Way Match Success</span>
            <span className="p-1.5 rounded-lg bg-violet-500/10 text-violet-400">
              <CheckCircle2 size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">100%</h3>
          <p className="text-xs text-zinc-500 mt-1">PO vs GRN vs Invoice</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
          {['All', 'Draft', 'Approved', 'Shipped', 'Received'].map(status => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                filterStatus === status
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/[0.03] text-zinc-400 hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input 
            type="text"
            placeholder="Search vendor or PO #..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#0a0a0a] border border-white/[0.08] rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Purchase Orders Table */}
      <div className="bg-[#0a0a0a] border border-white/[0.06] rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] bg-white/[0.02] text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                <th className="py-4 px-6">PO Number</th>
                <th className="py-4 px-6">Vendor Name</th>
                <th className="py-4 px-6">Items Description</th>
                <th className="py-4 px-6">Delivery Hub</th>
                <th className="py-4 px-6">Promised Date</th>
                <th className="py-4 px-6 text-right">Amount (USD)</th>
                <th className="py-4 px-6 text-center">Status</th>
                <th className="py-4 px-6 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filteredOrders.map(po => (
                <tr key={po.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-4 px-6 font-mono text-blue-400 font-bold">{po.id}</td>
                  <td className="py-4 px-6 font-medium text-white">{po.vendor}</td>
                  <td className="py-4 px-6 text-zinc-300">{po.itemsSummary}</td>
                  <td className="py-4 px-6 text-zinc-400">{po.warehouse}</td>
                  <td className="py-4 px-6 text-zinc-400">{po.deliveryDate}</td>
                  <td className="py-4 px-6 text-right font-mono font-bold text-white">
                    ${po.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-4 px-6 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      po.status === 'Received' ? 'bg-emerald-500/10 text-emerald-400' :
                      po.status === 'Shipped' ? 'bg-blue-500/10 text-blue-400' :
                      po.status === 'Approved' ? 'bg-purple-500/10 text-purple-400' :
                      'bg-zinc-800 text-zinc-400'
                    }`}>
                      {po.status}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right">
                    {po.status !== 'Received' ? (
                      <button
                        onClick={() => handleAdvanceStatus(po.id)}
                        className="px-3 py-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1"
                      >
                        {po.status === 'Draft' ? 'Approve' : po.status === 'Approved' ? 'Mark Shipped' : 'Receive GRN'}
                        <ArrowRight size={12} />
                      </button>
                    ) : (
                      <span className="text-xs text-emerald-400 font-medium inline-flex items-center gap-1">
                        <CheckCircle2 size={14} /> Stock Received
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal for Creating PO */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="text-lg font-bold text-white">Issue Vendor Purchase Order (PO)</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Supplier / Vendor</label>
                <input 
                  type="text"
                  required
                  value={formData.vendor}
                  onChange={(e) => setFormData({ ...formData, vendor: e.target.value })}
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Items / Materials Requisition Description</label>
                <textarea 
                  required
                  rows={2}
                  value={formData.itemsSummary}
                  onChange={(e) => setFormData({ ...formData, itemsSummary: e.target.value })}
                  placeholder="e.g. 100x Electronic Control Modules (Part #ECM-491)"
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Receiving Warehouse Hub</label>
                  <select
                    value={formData.warehouse}
                    onChange={(e) => setFormData({ ...formData, warehouse: e.target.value })}
                    className="w-full bg-[#0a0a0a] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="Central Distribution Hub">Central Distribution Hub</option>
                    <option value="West Coast Transit">West Coast Transit</option>
                    <option value="EU Logistics Center">EU Logistics Center</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Expected Delivery</label>
                  <input 
                    type="date"
                    required
                    value={formData.deliveryDate}
                    onChange={(e) => setFormData({ ...formData, deliveryDate: e.target.value })}
                    className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Total Purchase Order Value (USD)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 font-bold">$</span>
                  <input 
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full pl-8 pr-4 py-2 bg-white/[0.03] border border-white/[0.08] rounded-xl text-white font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-white/[0.04] text-zinc-300 rounded-xl text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-sm shadow-md"
                >
                  Generate PO Document
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

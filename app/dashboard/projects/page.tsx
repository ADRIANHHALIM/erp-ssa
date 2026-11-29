// app/dashboard/projects/page.tsx
'use client';

import React, { useState } from 'react';
import { 
  FolderKanban, 
  Plus, 
  Search, 
  Clock, 
  CheckCircle2, 
  DollarSign, 
  Users, 
  X,
  Calendar,
  Briefcase
} from 'lucide-react';

interface Project {
  id: string;
  name: string;
  client: string;
  budget: number;
  spent: number;
  hoursLogged: number;
  deadline: string;
  progress: number;
  status: 'In Progress' | 'Under Review' | 'Completed' | 'Planning';
}

interface TimesheetEntry {
  id: string;
  projectName: string;
  employee: string;
  date: string;
  hours: number;
  activity: string;
  billable: boolean;
}

const initialProjects: Project[] = [
  { id: 'PRJ-101', name: 'Global ERP Cloud Migration', client: 'TechNova Solutions', budget: 125000, spent: 78400, hoursLogged: 520, deadline: '2026-07-15', progress: 65, status: 'In Progress' },
  { id: 'PRJ-102', name: 'Smart IoT Gateway Firmware v3', client: 'Apex Robotics', budget: 85000, spent: 61200, hoursLogged: 410, deadline: '2026-06-01', progress: 80, status: 'Under Review' },
  { id: 'PRJ-103', name: 'Automated Logistics Dispatch Portal', client: 'Global Transport Inc', budget: 45000, spent: 12000, hoursLogged: 95, deadline: '2026-08-30', progress: 30, status: 'In Progress' },
  { id: 'PRJ-104', name: 'Corporate Cyber Security Audit', client: 'FinCorp Holdings', budget: 35000, spent: 35000, hoursLogged: 240, deadline: '2026-04-20', progress: 100, status: 'Completed' },
];

const initialTimesheets: TimesheetEntry[] = [
  { id: 'TS-01', projectName: 'Global ERP Cloud Migration', employee: 'Sarah Jenkins', date: '2026-05-02', hours: 7.5, activity: 'PostgreSQL schema optimization & index tuning', billable: true },
  { id: 'TS-02', projectName: 'Smart IoT Gateway Firmware v3', employee: 'Michael Chen', date: '2026-05-02', hours: 6.0, activity: 'MQTT protocol packet buffer integration test', billable: true },
  { id: 'TS-03', projectName: 'Automated Logistics Dispatch Portal', employee: 'Rahim Khan', date: '2026-05-01', hours: 4.5, activity: 'Mapbox route waypoint calculation architecture', billable: true },
];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [timesheets, setTimesheets] = useState<TimesheetEntry[]>(initialTimesheets);
  const [activeTab, setActiveTab] = useState<'projects' | 'timesheets'>('projects');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Modal for new project
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [projectForm, setProjectForm] = useState({
    name: '',
    client: '',
    budget: '',
    deadline: '2026-09-30',
  });

  // Modal for log hours
  const [isTimeModalOpen, setIsTimeModalOpen] = useState(false);
  const [timeForm, setTimeForm] = useState({
    projectName: initialProjects[0].name,
    employee: 'Sarah Jenkins',
    hours: '4',
    activity: '',
    date: new Date().toISOString().split('T')[0],
  });

  const totalContractValue = projects.reduce((sum, p) => sum + p.budget, 0);
  const totalHours = projects.reduce((sum, p) => sum + p.hoursLogged, 0);

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const newPrj: Project = {
      id: `PRJ-10${projects.length + 5}`,
      name: projectForm.name,
      client: projectForm.client,
      budget: parseFloat(projectForm.budget) || 25000,
      spent: 0,
      hoursLogged: 0,
      deadline: projectForm.deadline,
      progress: 0,
      status: 'Planning',
    };
    setProjects([newPrj, ...projects]);
    setIsProjectModalOpen(false);
  };

  const handleLogHours = (e: React.FormEvent) => {
    e.preventDefault();
    const hrs = parseFloat(timeForm.hours) || 1;
    const newTS: TimesheetEntry = {
      id: `TS-0${timesheets.length + 4}`,
      projectName: timeForm.projectName,
      employee: timeForm.employee,
      date: timeForm.date,
      hours: hrs,
      activity: timeForm.activity || 'Client consultation & milestone tasks',
      billable: true,
    };
    setTimesheets([newTS, ...timesheets]);

    // Also update project logged hours
    setProjects(projects.map(p => p.name === timeForm.projectName ? { ...p, hoursLogged: p.hoursLogged + hrs } : p));
    setIsTimeModalOpen(false);
  };

  return (
    <div className="space-y-8 fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-white tracking-tight">Projects & Timesheets</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
              Professional Services
            </span>
          </div>
          <p className="text-zinc-400 text-sm mt-1">
            Track client milestones, budget vs actual expenditure & billable staff timesheets.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsTimeModalOpen(true)}
            className="px-4 py-2 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.08] rounded-xl text-sm font-medium flex items-center gap-1.5 transition-all"
          >
            <Clock size={16} /> Log Staff Hours
          </button>
          <button 
            onClick={() => setIsProjectModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-medium shadow-[0_0_15px_rgba(99,102,241,0.3)] flex items-center gap-2 transition-all"
          >
            <Plus size={16} /> New Project Contract
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Total Contract Value</span>
            <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <DollarSign size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">${totalContractValue.toLocaleString()}</h3>
          <p className="text-xs text-zinc-500 mt-1">Across all active contracts</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Total Billable Hours</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Clock size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">{totalHours} hrs</h3>
          <p className="text-xs text-emerald-400 mt-1">94.2% billable utilization</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Active Retainers</span>
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
              <Briefcase size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">
            {projects.filter(p => p.status === 'In Progress').length} Projects
          </h3>
          <p className="text-xs text-blue-400 mt-1">On delivery track</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Delivered Success</span>
            <span className="p-1.5 rounded-lg bg-violet-500/10 text-violet-400">
              <CheckCircle2 size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">100%</h3>
          <p className="text-xs text-zinc-500 mt-1">SLA milestone compliance</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-white/[0.06] pb-4">
        <button
          onClick={() => setActiveTab('projects')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'projects'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-zinc-400 hover:text-white bg-white/[0.02]'
          }`}
        >
          All Client Projects ({projects.length})
        </button>
        <button
          onClick={() => setActiveTab('timesheets')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'timesheets'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-zinc-400 hover:text-white bg-white/[0.02]'
          }`}
        >
          Staff Timesheet Feed ({timesheets.length})
        </button>
      </div>

      {/* Projects Grid */}
      {activeTab === 'projects' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {projects.map(prj => (
            <div key={prj.id} className="bg-[#0a0a0a] border border-white/[0.06] rounded-2xl p-6 space-y-4 hover:border-indigo-500/40 transition-all">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-xs font-mono text-indigo-400 font-bold">{prj.id}</span>
                  <h4 className="text-lg font-bold text-white mt-0.5">{prj.name}</h4>
                  <p className="text-xs text-zinc-400 font-medium">Client: {prj.client}</p>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  prj.status === 'Completed' ? 'bg-emerald-500/10 text-emerald-400' :
                  prj.status === 'Under Review' ? 'bg-amber-500/10 text-amber-400' :
                  'bg-indigo-500/10 text-indigo-300'
                }`}>
                  {prj.status}
                </span>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400">Milestone Progress</span>
                  <span className="text-white font-bold">{prj.progress}%</span>
                </div>
                <div className="w-full h-2 bg-white/[0.05] rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-500"
                    style={{ width: `${prj.progress}%` }}
                  />
                </div>
              </div>

              {/* Stats breakdown */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.04] text-center">
                <div>
                  <p className="text-xs text-zinc-500">Contract Budget</p>
                  <p className="text-sm font-bold text-white">${prj.budget.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Cost Incurred</p>
                  <p className="text-sm font-bold text-amber-400">${prj.spent.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Logged Hours</p>
                  <p className="text-sm font-bold text-emerald-400">{prj.hoursLogged} hrs</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Timesheets List */}
      {activeTab === 'timesheets' && (
        <div className="bg-[#0a0a0a] border border-white/[0.06] rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.02] text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  <th className="py-4 px-6">Date</th>
                  <th className="py-4 px-6">Consultant / Employee</th>
                  <th className="py-4 px-6">Project Engagement</th>
                  <th className="py-4 px-6">Logged Work Details</th>
                  <th className="py-4 px-6 text-center">Hours</th>
                  <th className="py-4 px-6 text-center">Billable Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {timesheets.map(ts => (
                  <tr key={ts.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-4 px-6 text-zinc-400 whitespace-nowrap">{ts.date}</td>
                    <td className="py-4 px-6 font-medium text-white">{ts.employee}</td>
                    <td className="py-4 px-6 text-indigo-400 font-medium">{ts.projectName}</td>
                    <td className="py-4 px-6 text-zinc-300">{ts.activity}</td>
                    <td className="py-4 px-6 text-center font-bold text-white font-mono">{ts.hours} hrs</td>
                    <td className="py-4 px-6 text-center">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400">
                        Billable
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Project Modal */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="text-lg font-bold text-white">Create New Project Engagement</h3>
              <button onClick={() => setIsProjectModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Project Name</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Mobile Application Redesign"
                  value={projectForm.name}
                  onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Client Organization</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Acme Corp / Stark Industries"
                  value={projectForm.client}
                  onChange={(e) => setProjectForm({ ...projectForm, client: e.target.value })}
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Budget (USD)</label>
                  <input 
                    type="number"
                    required
                    value={projectForm.budget}
                    onChange={(e) => setProjectForm({ ...projectForm, budget: e.target.value })}
                    className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Deadline</label>
                  <input 
                    type="date"
                    required
                    value={projectForm.deadline}
                    onChange={(e) => setProjectForm({ ...projectForm, deadline: e.target.value })}
                    className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setIsProjectModalOpen(false)}
                  className="px-4 py-2 bg-white/[0.04] text-zinc-300 rounded-xl text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm shadow-md"
                >
                  Initiate Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Time Modal */}
      {isTimeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="text-lg font-bold text-white">Log Billable Staff Hours</h3>
              <button onClick={() => setIsTimeModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleLogHours} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Assigned Project</label>
                <select
                  value={timeForm.projectName}
                  onChange={(e) => setTimeForm({ ...timeForm, projectName: e.target.value })}
                  className="w-full bg-[#0a0a0a] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.name}>{p.name} ({p.client})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Staff Member</label>
                  <input 
                    type="text"
                    required
                    value={timeForm.employee}
                    onChange={(e) => setTimeForm({ ...timeForm, employee: e.target.value })}
                    className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Hours Worked</label>
                  <input 
                    type="number"
                    step="0.5"
                    required
                    value={timeForm.hours}
                    onChange={(e) => setTimeForm({ ...timeForm, hours: e.target.value })}
                    className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Task Activity Description</label>
                <textarea 
                  required
                  rows={2}
                  placeholder="Summary of work delivered..."
                  value={timeForm.activity}
                  onChange={(e) => setTimeForm({ ...timeForm, activity: e.target.value })}
                  className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setIsTimeModalOpen(false)}
                  className="px-4 py-2 bg-white/[0.04] text-zinc-300 rounded-xl text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm shadow-md"
                >
                  Submit Timesheet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import type { ServiceCount } from '@/lib/admin/dashboard-stats';

const COLORS = ['#047857', '#10b981', '#34d399', '#6ee7b7', '#a7f3d0'];

export function ServicePopularityChart({ data }: { data: ServiceCount[] }) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 shadow-sm flex flex-col sm:p-6">
      <h3 className="text-base font-semibold text-gray-900 mb-6">Populære behandlinger (30 dage)</h3>
      {data.length === 0 ? (
        <p className="flex h-[300px] items-center justify-center text-center text-sm text-gray-500">
          Ingen bookinger de sidste 30 dage.
        </p>
      ) : (
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 300 }}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                paddingAngle={5}
                dataKey="value"
                nameKey="name"
                stroke="none"
              >
                {data.map((entry, index) => (
                  <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value} bookinger`, ""]}
                contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }}/>
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

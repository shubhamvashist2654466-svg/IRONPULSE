import React, { useState, useEffect, useCallback } from 'react';
import {
  Footprints,
  Flame,
  Moon,
  Clock,
  Compass,
  Save,
  Loader2,
  AlertCircle,
  Calendar
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { useToast } from '../context/ToastContext';
import { activityAPI, getErrorMessage } from '../services/api';

const todayISO = () => new Date().toISOString().split('T')[0];

export default function Activity() {
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [weeklyHistory, setWeeklyHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [metrics, setMetrics] = useState({
    steps: 0,
    stepTarget: 10000,
    activeCalories: 0,
    distanceKm: 0,
    activeMinutes: 0,
    sleepHours: 0,
    deepSleepPercent: 24,
    remSleepPercent: 22,
    lightSleepPercent: 54,
    restingHeartRate: 60,
  });

  const fetchActivity = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [dailyRes, weeklyRes] = await Promise.all([
        activityAPI.getDaily(selectedDate),
        activityAPI.getWeekly(),
      ]);

      const daily = dailyRes?.data?.data?.activity || {};
      const stages = daily.sleepStages || {};
      const totalStageMins = (stages.deepMinutes || 0) + (stages.remMinutes || 0) + (stages.lightMinutes || 0);

      setMetrics({
        steps: daily.steps ?? 0,
        stepTarget: daily.stepTarget ?? 10000,
        activeCalories: daily.activeCalories ?? 0,
        distanceKm: daily.distanceKm ?? 0,
        activeMinutes: daily.activeMinutes ?? 0,
        sleepHours: daily.sleepHours ?? 0,
        deepSleepPercent: totalStageMins > 0 ? Math.round((stages.deepMinutes / totalStageMins) * 100) : 24,
        remSleepPercent: totalStageMins > 0 ? Math.round((stages.remMinutes / totalStageMins) * 100) : 22,
        lightSleepPercent: totalStageMins > 0 ? Math.round((stages.lightMinutes / totalStageMins) * 100) : 54,
        restingHeartRate: daily.restingHeartRate ?? 60,
      });

      setWeeklyHistory(weeklyRes?.data?.data?.weekly || []);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Failed to fetch activity metrics from server.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  const stepProgress = metrics.stepTarget > 0
    ? Math.min(100, Math.round((metrics.steps / metrics.stepTarget) * 100))
    : 0;

  const handleUpdate = (field, val) => {
    setMetrics((prev) => ({
      ...prev,
      [field]: val,
    }));
  };

  const handleSaveActivity = async () => {
    setSaving(true);
    try {
      const sleepMins = Math.round((Number(metrics.sleepHours) || 0) * 60);
      await activityAPI.saveDaily({
        date: selectedDate,
        steps: Number(metrics.steps) || 0,
        stepTarget: Number(metrics.stepTarget) || 10000,
        activeCalories: Number(metrics.activeCalories) || 0,
        distanceKm: Number(metrics.distanceKm) || 0,
        activeMinutes: Number(metrics.activeMinutes) || 0,
        sleepHours: Number(metrics.sleepHours) || 0,
        sleepStages: {
          deepMinutes: Math.round(sleepMins * (metrics.deepSleepPercent / 100)),
          remMinutes: Math.round(sleepMins * (metrics.remSleepPercent / 100)),
          lightMinutes: Math.round(sleepMins * (metrics.lightSleepPercent / 100)),
        },
        restingHeartRate: Number(metrics.restingHeartRate) || 60,
      });

      await fetchActivity();
      showToast({
        type: 'success',
        title: 'Activity Saved!',
        message: `Daily telemetry for ${selectedDate} persisted to MongoDB.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: getErrorMessage(err, 'Could not save daily activity.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-950 py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-dark-700/60">
        <div>
          <span className="text-xs font-mono font-bold text-neon uppercase tracking-widest">
            BIOMETRICS & ACTIVITY TELEMETRY
          </span>
          <h1 className="text-3xl sm:text-5xl font-black font-display text-white mt-1 uppercase">
            DAILY ACTIVITY TELEMETRY
          </h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl leading-relaxed">
            Monitor non-exercise activity thermogenesis (NEAT), cardiovascular heart rate dynamics, nocturnal sleep architecture, and movement cadence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-dark-900 border border-dark-700 px-3 py-2.5 rounded-xl">
            <Calendar className="w-4 h-4 text-neon" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-mono text-white focus:outline-none"
            />
          </div>

          <button
            onClick={handleSaveActivity}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-3 rounded-xl bg-neon text-black font-extrabold text-xs hover:bg-neon-hover shadow-neon-sm transition-all disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Daily Activity'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-red-400 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={fetchActivity} className="px-3 py-1.5 rounded-lg bg-neon text-black font-bold">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-400 font-mono">
          <Loader2 className="w-5 h-5 animate-spin text-neon" />
          <span>Loading Activity Telemetry...</span>
        </div>
      ) : (
        <>
          {/* Main 4 Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700 flex flex-col justify-between shadow-xl">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-neon/15 border border-neon/30 flex items-center justify-center text-neon">
                  <Footprints className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono font-bold text-neon bg-neon/15 px-2 py-0.5 rounded">
                  {stepProgress}% GOAL
                </span>
              </div>

              <div className="mt-4">
                <span className="text-xs text-zinc-400 uppercase font-semibold">Step Cadence</span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <input
                    type="number"
                    min="0"
                    value={metrics.steps}
                    onChange={(e) => handleUpdate('steps', Number(e.target.value))}
                    className="bg-transparent text-3xl font-black font-display text-white w-32 focus:outline-none"
                  />
                  <span className="text-xs text-zinc-500 font-mono">/ {metrics.stepTarget}</span>
                </div>
                <div className="w-full bg-dark-800 h-2 rounded-full overflow-hidden mt-3">
                  <div className="bg-neon h-full rounded-full transition-all" style={{ width: `${stepProgress}%` }} />
                </div>
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700 flex flex-col justify-between shadow-xl">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
                  <Flame className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono text-zinc-400">EXERCISE + NEAT</span>
              </div>

              <div className="mt-4">
                <span className="text-xs text-zinc-400 uppercase font-semibold">Active Caloric Burn</span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <input
                    type="number"
                    min="0"
                    value={metrics.activeCalories}
                    onChange={(e) => handleUpdate('activeCalories', Number(e.target.value))}
                    className="bg-transparent text-3xl font-black font-display text-orange-400 w-28 focus:outline-none"
                  />
                  <span className="text-xs text-zinc-500 font-mono">kcal</span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-2">Click metric above to edit</p>
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700 flex flex-col justify-between shadow-xl">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Compass className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono text-zinc-400">DISTANCE</span>
              </div>

              <div className="mt-4">
                <span className="text-xs text-zinc-400 uppercase font-semibold">Walking Distance</span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={metrics.distanceKm}
                    onChange={(e) => handleUpdate('distanceKm', Number(e.target.value))}
                    className="bg-transparent text-3xl font-black font-display text-cyan-400 w-24 focus:outline-none"
                  />
                  <span className="text-xs text-zinc-500 font-mono">km</span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-2">Click metric above to edit</p>
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700 flex flex-col justify-between shadow-xl">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
                  <Clock className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono text-zinc-400">ELEVATED HR</span>
              </div>

              <div className="mt-4">
                <span className="text-xs text-zinc-400 uppercase font-semibold">Active Training Time</span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <input
                    type="number"
                    min="0"
                    value={metrics.activeMinutes}
                    onChange={(e) => handleUpdate('activeMinutes', Number(e.target.value))}
                    className="bg-transparent text-3xl font-black font-display text-purple-400 w-24 focus:outline-none"
                  />
                  <span className="text-xs text-zinc-500 font-mono">mins</span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-2">Zone 2 & Zone 3 training</p>
              </div>
            </div>
          </div>

          {/* Weekly Activity History Chart */}
          <div className="p-6 sm:p-8 rounded-3xl bg-dark-900 border border-dark-700/80 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Weekly Step History (7 Days)</h3>
                <p className="text-xs text-zinc-400">Persisted daily activity logs from MongoDB</p>
              </div>
              <span className="text-xs font-mono font-bold text-neon bg-neon/15 px-3 py-1 rounded-lg border border-neon/30">
                TODAY: {Number(metrics.steps).toLocaleString()} STEPS
              </span>
            </div>

            <div className="h-64 w-full flex items-center justify-center">
              {weeklyHistory.length === 0 ? (
                <p className="text-xs text-zinc-500 font-mono">
                  No weekly activity entries saved yet. Enter metrics above and click "Save Daily Activity".
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                    <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-dark-950 border border-dark-700 p-2.5 rounded-xl shadow-xl text-xs">
                              <p className="font-bold text-white mb-0.5">{label}</p>
                              <p className="text-neon font-mono">{payload[0].value} steps</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="steps" fill="#C6FF3D" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Sleep Architecture Breakdown */}
          <div className="p-6 sm:p-8 rounded-3xl bg-dark-900 border border-dark-700/80 shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-dark-700 gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Nocturnal Recovery Architecture</h3>
                  <p className="text-xs text-zinc-400">Growth hormone & muscle repair telemetry</p>
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs font-mono">
                <div>
                  <span className="text-zinc-500 block text-[10px]">TOTAL SLEEP (HRS)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    value={metrics.sleepHours}
                    onChange={(e) => handleUpdate('sleepHours', Number(e.target.value))}
                    className="bg-dark-800 border border-dark-600 rounded-lg px-2 py-1 text-sm font-bold text-white w-20 focus:outline-none focus:border-neon"
                  />
                </div>
                <div>
                  <span className="text-zinc-500 block text-[10px]">RESTING HR (BPM)</span>
                  <input
                    type="number"
                    min="30"
                    max="200"
                    value={metrics.restingHeartRate}
                    onChange={(e) => handleUpdate('restingHeartRate', Number(e.target.value))}
                    className="bg-dark-800 border border-dark-600 rounded-lg px-2 py-1 text-sm font-bold text-neon w-20 focus:outline-none focus:border-neon"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-indigo-400">Deep Stage 3/4 Sleep (Physical Repair)</span>
                  <span className="text-white font-mono">{metrics.deepSleepPercent}%</span>
                </div>
                <div className="w-full bg-dark-800 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${metrics.deepSleepPercent}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-purple-400">REM Sleep (Neural Restoration & Motor Learning)</span>
                  <span className="text-white font-mono">{metrics.remSleepPercent}%</span>
                </div>
                <div className="w-full bg-dark-800 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-purple-500 h-full rounded-full" style={{ width: `${metrics.remSleepPercent}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-zinc-400">Light Sleep (Circadian Transition)</span>
                  <span className="text-white font-mono">{metrics.lightSleepPercent}%</span>
                </div>
                <div className="w-full bg-dark-800 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-zinc-600 h-full rounded-full" style={{ width: `${metrics.lightSleepPercent}%` }} />
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingDown,
  TrendingUp,
  Plus,
  Camera,
  Trash2,
  Loader2,
  AlertCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { progressAPI, workoutAPI, uploadAPI, API_ORIGIN, getErrorMessage } from '../services/api';

const DAYS_SHORT = [
  { full: 'Monday', short: 'Mon' },
  { full: 'Tuesday', short: 'Tue' },
  { full: 'Wednesday', short: 'Wed' },
  { full: 'Thursday', short: 'Thu' },
  { full: 'Friday', short: 'Fri' },
  { full: 'Saturday', short: 'Sat' },
  { full: 'Sunday', short: 'Sun' },
];

const todayISO = () => new Date().toISOString().split('T')[0];

function resolveImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_ORIGIN}${url}`;
}

export default function Progress() {
  const { user, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ startWeight: 0, currentWeight: 0, weightChange: 0, totalEntries: 0 });
  const [workoutFrequency, setWorkoutFrequency] = useState([]);
  const [workoutStats, setWorkoutStats] = useState({ total: 0, completed: 0, completionRate: 0 });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [addLogModalOpen, setAddLogModalOpen] = useState(false);
  const [logDate, setLogDate] = useState(todayISO);
  const [newWeight, setNewWeight] = useState('');
  const [newBodyFat, setNewBodyFat] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [measurements, setMeasurements] = useState({
    chest: '',
    arms: '',
    waist: '',
    thighs: '',
    shoulders: '',
  });

  const [beforePhoto, setBeforePhoto] = useState('');
  const [currentPhoto, setCurrentPhoto] = useState('');

  const fetchProgress = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [histRes, sumRes, workRes] = await Promise.all([
        progressAPI.getHistory(),
        progressAPI.getSummary(),
        workoutAPI.getAll().catch(() => null),
      ]);

      const fetchedLogs = histRes?.data?.data?.logs || [];
      setLogs(fetchedLogs);
      setSummary(sumRes?.data?.data || { startWeight: 0, currentWeight: 0, weightChange: 0, totalEntries: 0 });

      // Hydrate latest measurements & photos from latest logs if present
      const latestWithMeas = [...fetchedLogs].reverse().find((l) => l.measurements);
      if (latestWithMeas?.measurements) {
        setMeasurements({
          chest: latestWithMeas.measurements.chest || '',
          arms: latestWithMeas.measurements.arms || '',
          waist: latestWithMeas.measurements.waist || '',
          thighs: latestWithMeas.measurements.thighs || '',
          shoulders: latestWithMeas.measurements.shoulders || '',
        });
      }

      const firstWithFront = fetchedLogs.find((l) => l.photos?.front);
      const latestWithCurrent = [...fetchedLogs].reverse().find((l) => l.photos?.side || l.photos?.back || l.photos?.front);
      if (firstWithFront?.photos?.front) setBeforePhoto(resolveImageUrl(firstWithFront.photos.front));
      if (latestWithCurrent?.photos?.side) setCurrentPhoto(resolveImageUrl(latestWithCurrent.photos.side));
      else if (latestWithCurrent?.photos?.front && fetchedLogs.length > 1) {
        setCurrentPhoto(resolveImageUrl(latestWithCurrent.photos.front));
      }

      // Compute weekly training bar chart from MongoDB workouts
      const workouts = workRes?.data?.data?.workouts || [];
      const wSummary = workRes?.data?.data?.summary || { total: 0, completed: 0, completionRate: 0 };
      setWorkoutStats(wSummary);

      const freqData = DAYS_SHORT.map(({ full, short }) => {
        const dayWorkouts = workouts.filter((w) => w.dayOfWeek === full);
        const duration = dayWorkouts.reduce((sum, w) => sum + (w.durationMinutes || 0), 0);
        return { day: short, duration, workouts: dayWorkouts.length };
      });
      setWorkoutFrequency(freqData);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Failed to fetch progress logs from server.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  const chartLogs = logs.map((l) => ({
    ...l,
    label: l.date,
    target: 76.0,
  }));

  const startWeight = summary.startWeight || logs[0]?.weight || user?.weight || 0;
  const currentWeight = summary.currentWeight || logs[logs.length - 1]?.weight || user?.weight || 0;
  const netWeightChange = summary.weightChange ?? Number((currentWeight - startWeight).toFixed(1));

  const handleAddLog = async (e) => {
    e.preventDefault();
    if (!newWeight) return;

    setSaving(true);
    try {
      const payload = {
        date: logDate,
        weight: parseFloat(newWeight),
        ...(newBodyFat ? { bodyFatPercentage: parseFloat(newBodyFat) } : {}),
        ...(newNotes.trim() ? { notes: newNotes.trim() } : {}),
      };

      await progressAPI.log(payload);
      await Promise.all([fetchProgress(), refreshProfile()]);

      setAddLogModalOpen(false);
      setNewWeight('');
      setNewBodyFat('');
      setNewNotes('');

      showToast({
        type: 'success',
        title: 'Progress Entry Saved!',
        message: `Check-in logged (${payload.weight} kg) to MongoDB.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Log Failed',
        message: getErrorMessage(err, 'Could not save progress check-in.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMeasurements = async () => {
    const parsed = {};
    Object.entries(measurements).forEach(([k, v]) => {
      const num = parseFloat(String(v).replace(/[^\d.]/g, ''));
      if (!isNaN(num) && num > 0) parsed[k] = num;
    });

    if (Object.keys(parsed).length === 0) {
      showToast({
        type: 'error',
        title: 'Enter Measurements',
        message: 'Please enter at least one numeric circumference in cm.',
      });
      return;
    }

    setSaving(true);
    try {
      await progressAPI.log({
        date: todayISO(),
        weight: Number(currentWeight) || Number(user?.weight) || 75,
        measurements: parsed,
        notes: 'Body circumference update',
      });
      await fetchProgress();
      showToast({
        type: 'success',
        title: 'Measurements Saved',
        message: 'Circumference telemetry persisted to MongoDB.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: getErrorMessage(err, 'Could not save measurements.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLog = async (id) => {
    try {
      await progressAPI.remove(id);
      await fetchProgress();
      showToast({
        type: 'info',
        title: 'Entry Deleted',
        message: 'Progress log removed from MongoDB.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getErrorMessage(err, 'Could not remove progress entry.'),
      });
    }
  };

  const handlePhotoUpload = async (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSaving(true);
    try {
      const uploadRes = await uploadAPI.image(file);
      const uploadedUrl = uploadRes?.data?.data?.url;
      if (!uploadedUrl) throw new Error('Image upload did not return a URL');

      const photosPayload =
        type === 'before' ? { front: uploadedUrl } : { side: uploadedUrl };

      await progressAPI.log({
        date: todayISO(),
        weight: Number(currentWeight) || Number(user?.weight) || 75,
        photos: photosPayload,
        notes: `${type === 'before' ? 'Baseline' : 'Current'} transformation photo`,
      });

      if (type === 'before') setBeforePhoto(resolveImageUrl(uploadedUrl));
      else setCurrentPhoto(resolveImageUrl(uploadedUrl));

      await fetchProgress();
      showToast({
        type: 'success',
        title: 'Photo Uploaded!',
        message: 'Transformation photo saved to backend storage.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Upload Failed',
        message: getErrorMessage(err, 'Could not upload photo.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-950 py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-dark-700/60">
        <div>
          <span className="text-xs font-mono font-bold text-neon uppercase tracking-widest">
            LONGITUDINAL PHYSIOMETRICS
          </span>
          <h1 className="text-3xl sm:text-5xl font-black font-display text-white mt-1 uppercase">
            PROGRESS TRACKER
          </h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl leading-relaxed">
            Data-driven transformation telemetry. Monitor body mass trends, volume loads, measurements, and visual before-and-after timelines.
          </p>
        </div>

        <button
          onClick={() => setAddLogModalOpen(true)}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-neon text-black font-extrabold text-xs hover:bg-neon-hover shadow-neon-sm transition-all shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Log New Check-in</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-red-400 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={fetchProgress} className="px-3 py-1.5 rounded-lg bg-neon text-black font-bold">
            Retry
          </button>
        </div>
      )}

      {/* KPI Headline Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Current Weight</span>
          <p className="text-3xl font-black font-display text-white mt-1">{currentWeight || '--'} kg</p>
          <span className="text-[11px] text-zinc-500 font-mono">Started: {startWeight || '--'} kg</span>
        </div>

        <div className="p-5 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Net Weight Change</span>
          <div className="flex items-center gap-2 mt-1">
            <p className={`text-3xl font-black font-display ${netWeightChange <= 0 ? 'text-neon' : 'text-cyan-400'}`}>
              {netWeightChange > 0 ? `+${netWeightChange}` : netWeightChange} kg
            </p>
            {netWeightChange <= 0 ? (
              <TrendingDown className="w-5 h-5 text-neon" />
            ) : (
              <TrendingUp className="w-5 h-5 text-cyan-400" />
            )}
          </div>
          <span className="text-[11px] text-zinc-500 font-mono">Across {logs.length} check-ins</span>
        </div>

        <div className="p-5 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Workout Adherence</span>
          <p className="text-3xl font-black font-display text-neon mt-1">{workoutStats.completionRate || 0}%</p>
          <span className="text-[11px] text-zinc-500 font-mono">
            {workoutStats.completed || 0} / {workoutStats.total || 0} scheduled
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Weekly Sessions</span>
          <p className="text-3xl font-black font-display text-cyan-400 mt-1">{workoutStats.total || 0} Days</p>
          <span className="text-[11px] text-zinc-500 font-mono">Logged in planner</span>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-400 font-mono">
          <Loader2 className="w-5 h-5 animate-spin text-neon" />
          <span>Loading Progress Telemetry...</span>
        </div>
      ) : (
        <>
          {/* Analytics Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700/80 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Body Mass Progression (kg)</h3>
                  <p className="text-xs text-zinc-400">Logged check-ins stored in MongoDB</p>
                </div>
                <span className="text-xs font-mono font-bold text-neon bg-neon/15 px-2.5 py-1 rounded-lg border border-neon/30">
                  {logs.length} ENTRIES
                </span>
              </div>

              <div className="h-64 w-full flex items-center justify-center">
                {chartLogs.length === 0 ? (
                  <p className="text-xs text-zinc-500 font-mono">
                    No weight logs recorded yet. Click "Log New Check-in" to start!
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartLogs} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                      <XAxis dataKey="label" stroke="#71717a" fontSize={11} />
                      <YAxis domain={['dataMin - 2', 'dataMax + 2']} stroke="#71717a" fontSize={11} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-dark-950 border border-dark-700 p-3 rounded-xl shadow-xl text-xs">
                                <p className="font-bold text-white mb-1">{label}</p>
                                <p className="text-neon font-mono">Weight: {payload[0].value} kg</p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="weight"
                        stroke="#C6FF3D"
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#C6FF3D', stroke: '#080808', strokeWidth: 2 }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700/80 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Weekly Training Duration (Mins)</h3>
                  <p className="text-xs text-zinc-400">Planned duration per day from your Workout Planner</p>
                </div>
                <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-500/15 px-2.5 py-1 rounded-lg border border-cyan-500/30">
                  {workoutStats.total} SESSIONS
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={workoutFrequency} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                    <XAxis dataKey="day" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-dark-950 border border-dark-700 p-3 rounded-xl shadow-xl text-xs">
                              <p className="font-bold text-white mb-1">{label}</p>
                              <p className="text-cyan-400 font-mono">Duration: {payload[0].value} mins</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="duration" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Check-in History Table */}
          {logs.length > 0 && (
            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700/80 space-y-4">
              <h3 className="text-base font-bold text-white">Check-In History</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {[...logs].reverse().map((entry) => (
                  <div
                    key={entry._id}
                    className="flex items-center justify-between p-3 rounded-xl bg-dark-850 border border-dark-750 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-zinc-400">{entry.date}</span>
                      <span className="font-bold text-neon">{entry.weight} kg</span>
                      {entry.bodyFatPercentage && (
                        <span className="text-cyan-400 font-mono">{entry.bodyFatPercentage}% BF</span>
                      )}
                      {entry.notes && <span className="text-zinc-400 italic">— {entry.notes}</span>}
                    </div>
                    <button
                      onClick={() => handleDeleteLog(entry._id)}
                      className="text-zinc-500 hover:text-red-400 p-1"
                      title="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Body Measurements & Photos */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 p-6 rounded-3xl bg-dark-900 border border-dark-700/80 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-dark-700">
                <h3 className="text-base font-bold text-white">Body Circumferences (cm)</h3>
                <span className="text-xs text-zinc-400 font-mono">Saved to MongoDB</span>
              </div>

              <div className="space-y-3">
                {Object.entries(measurements).map(([part, val]) => (
                  <div
                    key={part}
                    className="flex items-center justify-between p-3 rounded-xl bg-dark-850 border border-dark-750"
                  >
                    <span className="text-xs font-semibold text-zinc-300 capitalize">{part} (cm)</span>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="e.g. 102"
                      value={val}
                      onChange={(e) => setMeasurements({ ...measurements, [part]: e.target.value })}
                      className="bg-dark-900 border border-dark-700 rounded-lg px-2.5 py-1 text-xs text-neon font-mono font-bold text-right w-24 focus:outline-none focus:border-neon"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <button
                  onClick={handleSaveMeasurements}
                  disabled={saving}
                  className="w-full py-2.5 rounded-xl bg-dark-800 hover:bg-dark-700 text-neon font-bold text-xs border border-neon/30 transition-all disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Measurements'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 p-6 rounded-3xl bg-dark-900 border border-dark-700/80 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-dark-700">
                <div>
                  <h3 className="text-base font-bold text-white">Visual Transformation Telemetry</h3>
                  <p className="text-xs text-zinc-400">Before & Current side-by-side comparison</p>
                </div>
                <span className="text-xs font-mono font-bold text-neon bg-neon/15 px-2.5 py-1 rounded-lg border border-neon/30">
                  {netWeightChange > 0 ? `+${netWeightChange}` : netWeightChange} KG NET
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="relative h-64 rounded-2xl overflow-hidden bg-dark-950 border border-dark-700 group">
                    <img
                      src={
                        beforePhoto ||
                        'https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=500&q=80'
                      }
                      alt="Before"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2 bg-dark-950/80 px-2.5 py-1 rounded-md text-[10px] font-mono font-bold text-zinc-400 border border-dark-700">
                      BASELINE ({startWeight || '--'} KG)
                    </div>
                    <label className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center cursor-pointer transition-opacity text-white text-xs font-semibold gap-1">
                      <Camera className="w-5 h-5 text-neon" />
                      <span>Upload Before Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e, 'before')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="relative h-64 rounded-2xl overflow-hidden bg-dark-950 border border-dark-700 group">
                    <img
                      src={
                        currentPhoto ||
                        'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=500&q=80'
                      }
                      alt="Current"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2 bg-neon text-black px-2.5 py-1 rounded-md text-[10px] font-mono font-bold">
                      CURRENT ({currentWeight || '--'} KG)
                    </div>
                    <label className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center cursor-pointer transition-opacity text-white text-xs font-semibold gap-1">
                      <Camera className="w-5 h-5 text-neon" />
                      <span>Upload Current Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e, 'current')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Add Check-in Modal */}
      {addLogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-dark-900 border border-dark-600 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white">Log New Check-in</h3>
            <form onSubmit={handleAddLog} className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 font-semibold block mb-1">Check-in Date</label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  required
                  className="w-full bg-dark-800 border border-dark-600 rounded-xl px-4 py-2.5 text-sm text-white font-bold focus:outline-none focus:border-neon"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-semibold block mb-1">Body Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="30"
                  max="300"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  placeholder="e.g. 78.1"
                  required
                  className="w-full bg-dark-800 border border-dark-600 rounded-xl px-4 py-2.5 text-sm text-white font-bold focus:outline-none focus:border-neon"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-semibold block mb-1">Body Fat % (Optional)</label>
                <input
                  type="number"
                  step="0.1"
                  min="3"
                  max="60"
                  value={newBodyFat}
                  onChange={(e) => setNewBodyFat(e.target.value)}
                  placeholder="e.g. 14.2"
                  className="w-full bg-dark-800 border border-dark-600 rounded-xl px-4 py-2.5 text-sm text-white font-bold focus:outline-none focus:border-neon"
                />
              </div>

              <div>
                <label className="text-xs text-zinc-400 font-semibold block mb-1">Check-in Notes (Optional)</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g. Morning fasted weigh-in"
                  className="w-full bg-dark-800 border border-dark-600 rounded-xl px-4 py-2.5 text-sm text-white font-bold focus:outline-none focus:border-neon"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddLogModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-dark-800 text-zinc-400 text-xs font-semibold hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-neon text-black text-xs font-bold hover:bg-neon-hover shadow-neon-sm disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

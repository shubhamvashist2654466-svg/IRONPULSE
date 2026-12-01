import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Dumbbell,
  Clock,
  Layers,
  Loader2,
  AlertCircle,
  Check
} from 'lucide-react';
import { PRESET_SPLITS } from '../data/workoutPlans';
import RestTimer from '../components/RestTimer';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { workoutAPI, exerciseAPI, getErrorMessage } from '../services/api';

const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const SPLIT_LABEL_MAP = {
  ppl: 'Push Pull Legs',
  bro_split: 'Bro Split',
  upper_lower: 'Upper Lower',
  full_body: 'Full Body',
};

function buildEmptyWeek() {
  return DAYS_OF_WEEK.map((day) => ({
    _id: null,
    day,
    focus: 'Rest & Recovery',
    splitType: 'Custom',
    isCompleted: false,
    exercises: [],
  }));
}

function mapBackendWorkoutsToWeek(workouts = []) {
  const week = buildEmptyWeek();
  workouts.forEach((w) => {
    const idx = DAYS_OF_WEEK.indexOf(w.dayOfWeek);
    if (idx !== -1) {
      week[idx] = {
        _id: w._id,
        day: w.dayOfWeek,
        title: w.title,
        focus: w.focus || 'General Conditioning',
        splitType: w.splitType || 'Custom',
        isCompleted: Boolean(w.isCompleted),
        exercises: (w.exercises || []).map((ex) => ({
          ...ex,
          rest: ex.rest || `${ex.restSeconds || 90}s`,
        })),
      };
    }
  });
  return week;
}

export default function WorkoutPlanner() {
  const [weeklyPlan, setWeeklyPlan] = useState(buildEmptyWeek);
  const [libraryExercises, setLibraryExercises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [exerciseModalOpen, setExerciseModalOpen] = useState(false);
  const [selectedSplitKey, setSelectedSplitKey] = useState('custom');

  const { showToast } = useToast();
  const { refreshProfile } = useAuth();

  const fetchWorkouts = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [wRes, eRes] = await Promise.all([
        workoutAPI.getAll(),
        exerciseAPI.getAll({ limit: 50 }).catch(() => null),
      ]);
      const fetchedWorkouts = wRes?.data?.data?.workouts || [];
      setWeeklyPlan(mapBackendWorkoutsToWeek(fetchedWorkouts));
      if (fetchedWorkouts[0]?.splitType) {
        setSelectedSplitKey(fetchedWorkouts[0].splitType);
      }
      if (eRes?.data?.data) {
        setLibraryExercises(eRes.data.data);
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Failed to load workout schedule from backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkouts();
  }, [fetchWorkouts]);

  const currentDayData = weeklyPlan[selectedDayIndex] || buildEmptyWeek()[selectedDayIndex];

  const persistDayToBackend = async (dayObj, dayIdx) => {
    const dayName = DAYS_OF_WEEK[dayIdx];
    const payload = {
      title: dayObj.title || `${dayName} Session`,
      splitType: ['Push Pull Legs', 'Bro Split', 'Upper Lower', 'Full Body', 'Custom'].includes(dayObj.splitType)
        ? dayObj.splitType
        : 'Custom',
      dayOfWeek: dayName,
      focus: dayObj.focus || 'General Conditioning',
      exercises: (dayObj.exercises || []).map((ex) => ({
        exercise: ex.exercise || undefined,
        name: ex.name,
        sets: Number(ex.sets) || 3,
        reps: String(ex.reps || '8-12'),
        weight: String(ex.weight || '0 kg'),
        restSeconds: parseInt(String(ex.restSeconds || ex.rest || '90'), 10) || 90,
        completed: Boolean(ex.completed),
      })),
    };

    setSaving(true);
    try {
      let saved;
      if (dayObj._id) {
        const { data } = await workoutAPI.update(dayObj._id, payload);
        saved = data?.data?.workout;
      } else {
        const { data } = await workoutAPI.create(payload);
        saved = data?.data?.workout;
      }
      if (saved) {
        setWeeklyPlan((prev) => {
          const copy = [...prev];
          copy[dayIdx] = {
            ...dayObj,
            _id: saved._id,
            title: saved.title,
            focus: saved.focus,
            splitType: saved.splitType,
            isCompleted: Boolean(saved.isCompleted),
            exercises: (saved.exercises || []).map((ex) => ({
              ...ex,
              rest: `${ex.restSeconds || 90}s`,
            })),
          };
          return copy;
        });
      }
      return true;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: getErrorMessage(err, 'Could not persist workout changes.'),
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const loadPresetSplit = async (splitKey) => {
    const preset = PRESET_SPLITS[splitKey];
    if (!preset) return;

    setSaving(true);
    try {
      // Remove existing saved workouts before applying template cleanly
      const existingIds = weeklyPlan.filter((d) => d._id).map((d) => d._id);
      await Promise.all(existingIds.map((id) => workoutAPI.remove(id)));

      const mappedSplitType = SPLIT_LABEL_MAP[splitKey] || 'Custom';
      const createdDays = await Promise.all(
        preset.days.map((d) =>
          workoutAPI.create({
            title: `${d.day} - ${d.focus}`,
            splitType: mappedSplitType,
            dayOfWeek: d.day,
            focus: d.focus,
            exercises: (d.exercises || []).map((ex) => ({
              name: ex.name,
              sets: Number(ex.sets) || 3,
              reps: String(ex.reps || '8-12'),
              weight: ex.weight || '0 kg',
              restSeconds: parseInt(String(ex.rest || '90'), 10) || 90,
              completed: false,
            })),
          })
        )
      );

      const newWorkouts = createdDays.map((res) => res?.data?.data?.workout).filter(Boolean);
      setWeeklyPlan(mapBackendWorkoutsToWeek(newWorkouts));
      setSelectedSplitKey(splitKey);
      showToast({
        type: 'success',
        title: 'Workout Split Saved!',
        message: `Applied ${preset.name} and saved to your MongoDB profile.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Template Error',
        message: getErrorMessage(err, 'Could not apply preset split.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleExerciseComplete = async (exerciseIdx) => {
    const updatedDay = JSON.parse(JSON.stringify(currentDayData));
    if (updatedDay.exercises?.[exerciseIdx]) {
      updatedDay.exercises[exerciseIdx].completed = !updatedDay.exercises[exerciseIdx].completed;
    }
    setWeeklyPlan((prev) => prev.map((d, i) => (i === selectedDayIndex ? updatedDay : d)));
    await persistDayToBackend(updatedDay, selectedDayIndex);
  };

  const toggleDayComplete = async () => {
    if (!currentDayData._id) {
      const ok = await persistDayToBackend(currentDayData, selectedDayIndex);
      if (!ok) return;
    }
    setSaving(true);
    try {
      const targetId = weeklyPlan[selectedDayIndex]._id || currentDayData._id;
      if (!targetId) return;
      const { data } = await workoutAPI.toggleComplete(targetId);
      const updated = data?.data?.workout;
      if (updated) {
        setWeeklyPlan((prev) => {
          const copy = [...prev];
          copy[selectedDayIndex] = {
            ...copy[selectedDayIndex],
            isCompleted: Boolean(updated.isCompleted),
            exercises: (updated.exercises || []).map((ex) => ({
              ...ex,
              rest: `${ex.restSeconds || 90}s`,
            })),
          };
          return copy;
        });
        await refreshProfile();
        showToast({
          type: 'success',
          title: updated.isCompleted ? 'Workout Completed!' : 'Workout Reopened',
          message: data?.message || 'Workout status updated.',
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error',
        message: getErrorMessage(err, 'Could not update workout completion.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const removeExercise = async (exerciseIdx) => {
    const updatedDay = JSON.parse(JSON.stringify(currentDayData));
    updatedDay.exercises.splice(exerciseIdx, 1);
    setWeeklyPlan((prev) => prev.map((d, i) => (i === selectedDayIndex ? updatedDay : d)));
    const ok = await persistDayToBackend(updatedDay, selectedDayIndex);
    if (ok) {
      showToast({
        type: 'info',
        title: 'Exercise Removed',
        message: 'Exercise removed and synced to backend.',
      });
    }
  };

  const handleDeleteDayWorkout = async () => {
    if (!currentDayData._id) return;
    setSaving(true);
    try {
      await workoutAPI.remove(currentDayData._id);
      setWeeklyPlan((prev) => {
        const copy = [...prev];
        copy[selectedDayIndex] = buildEmptyWeek()[selectedDayIndex];
        return copy;
      });
      showToast({
        type: 'info',
        title: 'Day Cleared',
        message: `${DAYS_OF_WEEK[selectedDayIndex]} workout deleted from database.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getErrorMessage(err, 'Could not delete workout.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const addExerciseToCurrentDay = async (ex) => {
    const updatedDay = JSON.parse(JSON.stringify(currentDayData));
    if (!updatedDay.exercises) updatedDay.exercises = [];
    updatedDay.exercises.push({
      exercise: ex._id,
      name: ex.name,
      sets: ex.defaultSets || 3,
      reps: ex.defaultReps || '10-12',
      rest: `${ex.restSeconds || 90}s`,
      restSeconds: ex.restSeconds || 90,
      weight: '0 kg',
      completed: false,
    });
    setExerciseModalOpen(false);
    const ok = await persistDayToBackend(updatedDay, selectedDayIndex);
    if (ok) {
      showToast({
        type: 'success',
        title: 'Exercise Added!',
        message: `${ex.name} saved to ${DAYS_OF_WEEK[selectedDayIndex]}.`,
      });
    }
  };

  const updateFocusLocal = (newFocus) => {
    setWeeklyPlan((prev) => {
      const copy = [...prev];
      copy[selectedDayIndex] = { ...copy[selectedDayIndex], focus: newFocus };
      return copy;
    });
  };

  // Weekly stats
  const totalExercisesWeekly = weeklyPlan.reduce((acc, day) => acc + (day.exercises?.length || 0), 0);
  const completedExercisesWeekly = weeklyPlan.reduce(
    (acc, day) => acc + (day.exercises?.filter((e) => e.completed).length || 0),
    0
  );
  const weeklyCompletionRate =
    totalExercisesWeekly > 0 ? Math.round((completedExercisesWeekly / totalExercisesWeekly) * 100) : 0;

  return (
    <div className="min-h-screen bg-dark-950 py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-dark-700/60">
        <div>
          <span className="text-xs font-mono font-bold text-neon uppercase tracking-widest">
            INTERACTIVE SCHEDULER & LOGBOOK
          </span>
          <h1 className="text-3xl sm:text-5xl font-black font-display text-white mt-1 uppercase">
            WORKOUT PLANNER
          </h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl leading-relaxed">
            Construct your weekly split, load scientific periodization templates, log sets and weights in real-time, and track workout completion streaks.
          </p>
        </div>

        {/* Preset Split Selector */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <span className="text-xs text-zinc-400 font-semibold uppercase tracking-wider">
            Load Template:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'ppl', label: 'Push Pull Legs' },
              { key: 'bro_split', label: 'Bro Split' },
              { key: 'upper_lower', label: 'Upper / Lower' },
              { key: 'full_body', label: 'Full Body' },
            ].map((split) => (
              <button
                key={split.key}
                disabled={saving}
                onClick={() => loadPresetSplit(split.key)}
                className={`text-xs px-3 py-2 rounded-xl border font-semibold transition-all disabled:opacity-50 ${
                  selectedSplitKey === split.key || selectedSplitKey === SPLIT_LABEL_MAP[split.key]
                    ? 'bg-neon text-black font-bold border-neon shadow-neon-sm'
                    : 'bg-dark-900 text-zinc-300 border-dark-700 hover:border-dark-600'
                }`}
              >
                {split.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-red-400 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={fetchWorkouts} className="px-3 py-1.5 rounded-lg bg-neon text-black font-bold">
            Retry
          </button>
        </div>
      )}

      {/* Weekly Stats Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Weekly Completion</span>
          <p className="text-2xl font-bold font-display text-neon mt-1">{weeklyCompletionRate}%</p>
          <div className="w-full bg-dark-700 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-neon h-full rounded-full transition-all duration-300" style={{ width: `${weeklyCompletionRate}%` }} />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Exercises Logged</span>
          <p className="text-2xl font-bold font-display text-white mt-1">
            {completedExercisesWeekly} <span className="text-xs text-zinc-400 font-normal">/ {totalExercisesWeekly}</span>
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">Across 7 days</p>
        </div>

        <div className="p-4 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Today's Focus</span>
          <p className="text-sm font-bold text-cyan-400 mt-1 line-clamp-1">{currentDayData.focus}</p>
          <p className="text-[11px] text-zinc-400 mt-1">{currentDayData.exercises?.length || 0} Movements</p>
        </div>

        <div className="p-4 rounded-2xl bg-dark-900 border border-dark-700">
          <span className="text-xs text-zinc-400 uppercase font-semibold">Active Split</span>
          <p className="text-sm font-bold text-white mt-1 uppercase">{String(selectedSplitKey).replace('_', ' ')}</p>
          <p className="text-[11px] text-neon mt-1">
            {saving ? 'Syncing to MongoDB...' : 'Synced to MongoDB'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="w-8 h-8 animate-spin text-neon" />
          <p className="text-xs font-mono uppercase">Loading your weekly workout plan...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Day Selector Navigation Column */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider px-1">
              Weekly Schedule
            </h3>
            <div className="space-y-2">
              {DAYS_OF_WEEK.map((day, idx) => {
                const dayObj = weeklyPlan[idx] || { focus: 'Rest', exercises: [] };
                const count = dayObj.exercises?.length || 0;
                const completedCount = dayObj.exercises?.filter((e) => e.completed).length || 0;
                const isSelected = selectedDayIndex === idx;

                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDayIndex(idx)}
                    className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all text-left ${
                      isSelected
                        ? 'bg-neon/15 border-neon/50 text-white shadow-neon-sm'
                        : 'bg-dark-900 border-dark-700 text-zinc-300 hover:bg-dark-850 hover:border-dark-600'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold ${isSelected ? 'text-neon' : 'text-white'}`}>
                          {day}
                        </span>
                        {(dayObj.isCompleted || (completedCount === count && count > 0)) && (
                          <CheckCircle2 className="w-4 h-4 text-neon shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5 truncate">{dayObj.focus}</p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-zinc-400 shrink-0 bg-dark-800 px-2 py-1 rounded-lg border border-dark-700">
                      {completedCount}/{count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-4">
              <RestTimer />
            </div>
          </div>

          {/* Selected Day Exercise Management & Log */}
          <div className="lg:col-span-2 space-y-6">
            <div className="p-6 rounded-3xl bg-dark-900 border border-dark-700/80 shadow-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-dark-700">
                <div>
                  <span className="text-xs font-mono text-neon font-bold uppercase tracking-widest">
                    DAY {selectedDayIndex + 1} OF 7
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black font-display text-white mt-0.5">
                    {DAYS_OF_WEEK[selectedDayIndex]}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={currentDayData.focus}
                    onChange={(e) => updateFocusLocal(e.target.value)}
                    onBlur={() => persistDayToBackend(weeklyPlan[selectedDayIndex], selectedDayIndex)}
                    placeholder="Focus (e.g. Chest & Triceps)"
                    className="bg-dark-800 border border-dark-600 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-neon font-semibold"
                  />
                  <button
                    onClick={() => setExerciseModalOpen(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neon text-black font-bold text-xs hover:bg-neon-hover shadow-neon-sm transition-all shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Exercise</span>
                  </button>
                  {currentDayData._id && (
                    <>
                      <button
                        onClick={toggleDayComplete}
                        disabled={saving}
                        className={`flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                          currentDayData.isCompleted
                            ? 'bg-neon/15 text-neon border-neon/40'
                            : 'bg-dark-800 text-zinc-300 border-dark-600 hover:border-neon'
                        }`}
                        title="Record Completed Workout"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{currentDayData.isCompleted ? 'Completed' : 'Complete'}</span>
                      </button>
                      <button
                        onClick={handleDeleteDayWorkout}
                        disabled={saving}
                        className="p-2 rounded-xl bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20"
                        title="Delete Day Workout"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-6 space-y-3">
                {(!currentDayData.exercises || currentDayData.exercises.length === 0) ? (
                  <div className="py-16 text-center text-zinc-500 text-sm">
                    <Dumbbell className="w-10 h-10 mx-auto text-zinc-600 mb-3 opacity-40" />
                    <p className="font-semibold text-zinc-400">Rest Day or No Exercises Assigned Yet.</p>
                    <p className="text-xs text-zinc-500 mt-1">
                      Click "Add Exercise" to schedule your compound or isolation movements for {DAYS_OF_WEEK[selectedDayIndex]}.
                    </p>
                    <button
                      onClick={() => setExerciseModalOpen(true)}
                      className="mt-4 px-4 py-2 rounded-xl bg-dark-800 hover:bg-dark-700 text-neon border border-neon/30 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Browse & Add Exercises</span>
                    </button>
                  </div>
                ) : (
                  currentDayData.exercises.map((ex, exIdx) => (
                    <div
                      key={ex._id || exIdx}
                      className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        ex.completed
                          ? 'bg-dark-850/50 border-neon/30 text-zinc-400'
                          : 'bg-dark-850 border-dark-700 hover:border-dark-600 text-white'
                      }`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <button
                          onClick={() => toggleExerciseComplete(exIdx)}
                          className="mt-0.5 text-zinc-500 hover:text-neon transition-colors shrink-0"
                        >
                          {ex.completed ? (
                            <CheckCircle2 className="w-6 h-6 text-neon" />
                          ) : (
                            <Circle className="w-6 h-6 hover:text-zinc-300" />
                          )}
                        </button>
                        <div>
                          <h4
                            className={`text-base font-bold transition-all ${
                              ex.completed ? 'line-through text-zinc-500' : 'text-white'
                            }`}
                          >
                            {ex.name}
                          </h4>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 mt-1">
                            <span className="flex items-center gap-1">
                              <Layers className="w-3.5 h-3.5 text-neon" />
                              {ex.sets} Sets
                            </span>
                            <span>•</span>
                            <span className="text-zinc-300 font-medium">{ex.reps} Reps</span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-zinc-500" />
                              {ex.rest || `${ex.restSeconds || 90}s`} Rest
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                        <div className="flex items-center gap-1 bg-dark-900 border border-dark-700 px-2.5 py-1.5 rounded-xl">
                          <span className="text-[11px] text-zinc-400">Weight:</span>
                          <input
                            type="text"
                            value={ex.weight || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWeeklyPlan((prev) => {
                                const copy = JSON.parse(JSON.stringify(prev));
                                copy[selectedDayIndex].exercises[exIdx].weight = val;
                                return copy;
                              });
                            }}
                            onBlur={() => persistDayToBackend(weeklyPlan[selectedDayIndex], selectedDayIndex)}
                            placeholder="80 kg"
                            className="w-16 bg-transparent text-xs text-neon font-bold text-center focus:outline-none"
                          />
                        </div>

                        <button
                          onClick={() => removeExercise(exIdx)}
                          className="p-2 rounded-xl text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          title="Remove Exercise"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Exercise Modal Picker */}
      {exerciseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-2xl bg-dark-900 border border-dark-600 rounded-3xl p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-dark-700">
              <h3 className="text-lg font-bold text-white">Select Exercise to Add</h3>
              <button
                onClick={() => setExerciseModalOpen(false)}
                className="text-zinc-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-2">
              {libraryExercises.length === 0 ? (
                <p className="text-center text-xs text-zinc-400 py-8">No exercises loaded from server.</p>
              ) : (
                libraryExercises.map((ex) => (
                  <div
                    key={ex._id || ex.slug}
                    onClick={() => addExerciseToCurrentDay(ex)}
                    className="p-3 rounded-xl bg-dark-850 hover:bg-dark-800 border border-dark-700 hover:border-neon cursor-pointer transition-all flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-3">
                      <img src={ex.image} alt={ex.name} className="w-12 h-12 rounded-lg object-cover" />
                      <div>
                        <h4 className="text-sm font-bold text-white group-hover:text-neon transition-colors">
                          {ex.name}
                        </h4>
                        <p className="text-xs text-zinc-400">
                          {ex.category} • {ex.equipment} • {ex.targetMuscle}
                        </p>
                      </div>
                    </div>
                    <button className="px-3 py-1.5 rounded-lg bg-neon/15 text-neon font-bold text-xs group-hover:bg-neon group-hover:text-black transition-all">
                      + Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

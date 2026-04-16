import { useEffect, useMemo, useState } from 'react'
import {
  addMealItem,
  addWorkoutEntry,
  createFoodItem,
  fetchAppData,
  loadCachedData,
  saveWeightLog,
} from './lib/dataStore'
import { seededFoods } from './lib/foodLibrary'

const today = new Date().toISOString().slice(0, 10)
const mealOptions = [
  'Breakfast',
  'Before lunch snack',
  'Lunch',
  'Evening snack',
  'Dinner',
  'Pre-workout',
  'Post-workout',
]

const tabItems = [
  { id: 'overview', label: 'Dashboard', shortLabel: 'Home', icon: 'grid' },
  { id: 'weight', label: 'Weight', shortLabel: 'Weight', icon: 'trend' },
  { id: 'nutrition', label: 'Macros', shortLabel: 'Macros', icon: 'meal' },
  { id: 'training', label: 'Workout', shortLabel: 'Workout', icon: 'dumbbell' },
]

function getInitialTab() {
  if (typeof window === 'undefined') return 'overview'
  const hash = window.location.hash.replace('#', '')
  return tabItems.some((tab) => tab.id === hash) ? hash : 'overview'
}

function formatNumber(value, digits = 0) {
  return Number(value || 0).toFixed(digits)
}

function sumMacros(items) {
  return items.reduce(
    (totals, item) => ({
      calories: totals.calories + item.calories,
      protein: totals.protein + item.protein,
      carbs: totals.carbs + item.carbs,
      fat: totals.fat + item.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

function getFoodMacros(food, grams) {
  const ratio = Number(grams || 0) / 100
  return {
    calories: food.calories * ratio,
    protein: food.protein * ratio,
    carbs: food.carbs * ratio,
    fat: food.fat * ratio,
  }
}

function dateOffset(baseDate, offset) {
  const date = new Date(baseDate)
  date.setDate(date.getDate() + offset)
  return date.toISOString().slice(0, 10)
}

function buildDateRange(endDate, days) {
  return Array.from({ length: days }, (_, index) => dateOffset(endDate, index - (days - 1)))
}

function getWeightArrow(delta) {
  if (delta > 0) return '↑'
  if (delta < 0) return '↓'
  return '→'
}

function linePath(points, width, height, padding, key) {
  if (points.length === 0) return ''

  const values = points.map((point) => point[key])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1

  return points
    .map((point, index) => {
      const x = padding + (index * (width - padding * 2)) / Math.max(points.length - 1, 1)
      const y = height - padding - ((point[key] - min) / range) * (height - padding * 2)
      return `${index === 0 ? 'M' : 'L'} ${x} ${y}`
    })
    .join(' ')
}

function calculateStreak(dates) {
  const uniqueSorted = [...new Set(dates)].sort().reverse()
  if (uniqueSorted.length === 0) return 0

  let streak = 0
  let cursor = today
  if (uniqueSorted[0] !== today) {
    const yesterday = dateOffset(today, -1)
    if (uniqueSorted[0] !== yesterday) return 0
    cursor = yesterday
  }

  while (uniqueSorted.includes(cursor)) {
    streak += 1
    cursor = dateOffset(cursor, -1)
  }

  return streak
}

function App() {
  const [data, setData] = useState(loadCachedData)
  const [activeTab, setActiveTab] = useState(getInitialTab)
  const [isSyncing, setIsSyncing] = useState(true)
  const [syncError, setSyncError] = useState('')
  const [selectedDate, setSelectedDate] = useState(today)
  const [dashboardRange, setDashboardRange] = useState(14)
  const [nutritionView, setNutritionView] = useState('main')
  const [foodSearch, setFoodSearch] = useState('')
  const [foodInput, setFoodInput] = useState('')
  const [weightSearch, setWeightSearch] = useState('')
  const [editingWeightDate, setEditingWeightDate] = useState(null)
  const [trainingSearchDate, setTrainingSearchDate] = useState('')
  const [weightForm, setWeightForm] = useState({ date: today, weight: '' })
  const [foodForm, setFoodForm] = useState({
    name: '',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    category: '',
    cuisine: '',
  })
  const [mealForm, setMealForm] = useState({
    date: today,
    mealName: 'Breakfast',
    foodId: seededFoods[0]?.id ?? '',
    grams: '',
  })
  const [workoutForm, setWorkoutForm] = useState({
    date: today,
    exercise: '',
    sets: '',
    reps: '',
    weight: '',
    pain: '',
    formNote: '',
    sessionNotes: '',
  })

  useEffect(() => {
    function syncTabFromHash() {
      setActiveTab(getInitialTab())
    }

    window.addEventListener('hashchange', syncTabFromHash)
    return () => window.removeEventListener('hashchange', syncTabFromHash)
  }, [])

  useEffect(() => {
    const nextHash = `#${activeTab}`
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash)
    }
  }, [activeTab])

  useEffect(() => {
    let cancelled = false

    async function syncFromSupabase() {
      try {
        setIsSyncing(true)
        setSyncError('')
        const nextData = await fetchAppData()
        if (cancelled) return

        setData(nextData)
        setMealForm((current) => ({
          ...current,
          foodId:
            current.foodId && nextData.foods.some((food) => food.id === current.foodId)
              ? current.foodId
              : (nextData.foods[0]?.id ?? ''),
        }))
      } catch (error) {
        if (!cancelled) {
          setSyncError(error.message ?? 'Could not load data from Supabase.')
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false)
        }
      }
    }

    syncFromSupabase()

    return () => {
      cancelled = true
    }
  }, [])

  const foodsById = useMemo(
    () => Object.fromEntries(data.foods.map((food) => [food.id, food])),
    [data.foods],
  )

  const sortedWeightLogs = useMemo(
    () => [...data.weightLogs].sort((a, b) => b.date.localeCompare(a.date)),
    [data.weightLogs],
  )

  const todayMeals = useMemo(() => data.meals.filter((meal) => meal.date === today), [data.meals])
  const selectedMeals = useMemo(() => data.meals.filter((meal) => meal.date === selectedDate), [data.meals, selectedDate])
  const todaysWorkout = useMemo(() => data.workouts.find((workout) => workout.date === today), [data.workouts])
  const detailedMeals = useMemo(
    () =>
      selectedMeals.map((meal) => {
        const items = meal.items.map((item) => {
          const food = foodsById[item.foodId]
          const macros = food ? getFoodMacros(food, item.grams) : { calories: 0, protein: 0, carbs: 0, fat: 0 }
          return {
            ...item,
            name: food?.name ?? 'Unknown food',
            cuisine: food?.cuisine ?? 'Custom',
            ...macros,
          }
        })

        return {
          ...meal,
          items,
          totals: sumMacros(items),
        }
      }),
    [foodsById, selectedMeals],
  )

  const todayTotals = useMemo(() => {
    const items = todayMeals.flatMap((meal) =>
      meal.items.map((item) => {
        const food = foodsById[item.foodId]
        return food ? getFoodMacros(food, item.grams) : { calories: 0, protein: 0, carbs: 0, fat: 0 }
      }),
    )
    return sumMacros(items)
  }, [foodsById, todayMeals])

  const rangeDates = useMemo(() => buildDateRange(today, dashboardRange), [dashboardRange])

  const rangeWeightPoints = useMemo(
    () =>
      rangeDates.map((date) => ({
        date,
        value: data.weightLogs.find((log) => log.date === date)?.weight ?? 0,
        hasData: data.weightLogs.some((log) => log.date === date),
      })),
    [data.weightLogs, rangeDates],
  )

  const calorieDailyPoints = useMemo(
    () =>
      rangeDates.map((date) => {
        const meals = data.meals.filter((meal) => meal.date === date)
        const dailyTotal = meals.flatMap((meal) =>
          meal.items.map((item) => {
            const food = foodsById[item.foodId]
            return food ? getFoodMacros(food, item.grams) : { calories: 0, protein: 0, carbs: 0, fat: 0 }
          }),
        )

        return {
          date,
          calories: sumMacros(dailyTotal).calories,
        }
      }),
    [data.meals, foodsById, rangeDates],
  )

  const calorieAlerts = useMemo(() => {
    return calorieDailyPoints.slice(1).flatMap((point, index) => {
      const previous = calorieDailyPoints[index]
      const diff = point.calories - previous.calories
      if (Math.abs(diff) < 500) return []

      return [
        {
          date: point.date,
          diff,
          label: diff > 0 ? 'large jump' : 'large drop',
        },
      ]
    })
  }, [calorieDailyPoints])

  const missedDays = useMemo(() => {
    return rangeDates.filter((date) => {
      const hasMeal = data.meals.some((meal) => meal.date === date)
      const hasWorkout = data.workouts.some((workout) => workout.date === date)
      const hasWeight = data.weightLogs.some((weight) => weight.date === date)
      return !hasMeal && !hasWorkout && !hasWeight
    })
  }, [data.meals, data.weightLogs, data.workouts, rangeDates])

  const workoutStreak = useMemo(
    () => calculateStreak(data.workouts.map((workout) => workout.date)),
    [data.workouts],
  )

  const weightStreak = useMemo(
    () => calculateStreak(data.weightLogs.map((log) => log.date)),
    [data.weightLogs],
  )

  const todayWeight = data.weightLogs.find((log) => log.date === today)?.weight
  const previousWeight = data.weightLogs.find((log) => log.date === dateOffset(today, -1))?.weight
  const weightDelta = todayWeight && previousWeight ? todayWeight - previousWeight : 0

  const beforeSleepChecks = {
    diet: todayTotals.calories >= data.profile.targetCalories * 0.92,
    workout: Boolean(todaysWorkout),
    weight: Boolean(todayWeight),
  }

  const filteredWeightLogs = useMemo(
    () => sortedWeightLogs.filter((log) => log.date.includes(weightSearch.trim())),
    [sortedWeightLogs, weightSearch],
  )

  const foodMatches = useMemo(() => {
    const query = foodInput.trim().toLowerCase()
    if (!query) return data.foods
    return data.foods.filter((food) => [food.name, food.category, food.cuisine].some((value) => value.toLowerCase().includes(query)))
  }, [data.foods, foodInput])

  const filteredFoodLibrary = useMemo(() => {
    const query = foodSearch.trim().toLowerCase()
    if (!query) return data.foods
    return data.foods.filter((food) => [food.name, food.category, food.cuisine].some((value) => value.toLowerCase().includes(query)))
  }, [data.foods, foodSearch])

  const filteredTrainingLogs = useMemo(
    () => [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)).filter((workout) => workout.date.includes(trainingSearchDate.trim())),
    [data.workouts, trainingSearchDate],
  )

  const foodUsageMap = useMemo(() => {
    const usage = {}
    data.meals.forEach((meal) => {
      meal.items.forEach((item) => {
        const entry = usage[item.foodId] ?? { count: 0, lastDate: meal.date }
        entry.count += 1
        if (meal.date > entry.lastDate) entry.lastDate = meal.date
        usage[item.foodId] = entry
      })
    })
    return usage
  }, [data.meals])

  const weightChartPath = useMemo(
    () => linePath(rangeWeightPoints.filter((point) => point.hasData).map((point) => ({ ...point, metric: point.value })), 560, 220, 22, 'metric'),
    [rangeWeightPoints],
  )

  const calorieChartPath = useMemo(
    () => linePath(calorieDailyPoints.map((point) => ({ ...point, metric: point.calories })), 560, 220, 22, 'metric'),
    [calorieDailyPoints],
  )

  function handleTabChange(nextTab) {
    setActiveTab(nextTab)
    if (nextTab !== 'nutrition') setNutritionView('main')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleSelectedDateChange(nextDate) {
    setSelectedDate(nextDate)
    setWeightForm((current) => ({ ...current, date: nextDate }))
    setMealForm((current) => ({ ...current, date: nextDate }))
    setWorkoutForm((current) => ({ ...current, date: nextDate }))
  }

  async function refreshData() {
    setIsSyncing(true)
    setSyncError('')

    try {
      const nextData = await fetchAppData()
      setData(nextData)
      setMealForm((current) => ({
        ...current,
        foodId:
          current.foodId && nextData.foods.some((food) => food.id === current.foodId)
            ? current.foodId
            : (nextData.foods[0]?.id ?? ''),
      }))
    } catch (error) {
      setSyncError(error.message ?? 'Could not refresh data from Supabase.')
    } finally {
      setIsSyncing(false)
    }
  }

  async function handleWeightSubmit(event) {
    event.preventDefault()
    if (!weightForm.date || !weightForm.weight) return

    try {
      await saveWeightLog({ date: weightForm.date, weight: Number(weightForm.weight) })
      await refreshData()
    } catch (error) {
      setSyncError(error.message ?? 'Could not save weight log.')
      return
    }

    setEditingWeightDate(null)
    setWeightForm((current) => ({ ...current, weight: '' }))
  }

  function handleEditWeight(log) {
    setEditingWeightDate(log.date)
    setWeightForm({ date: log.date, weight: String(log.weight) })
  }

  async function handleFoodSubmit(event) {
    event.preventDefault()
    if (!foodForm.name.trim()) return

    try {
      await createFoodItem(foodForm)
      await refreshData()
    } catch (error) {
      setSyncError(error.message ?? 'Could not save food item.')
      return
    }

    setFoodForm({
      name: '',
      calories: '',
      protein: '',
      carbs: '',
      fat: '',
      category: '',
      cuisine: '',
    })
    setNutritionView('library')
  }

  function handleFoodAutocompleteChange(value) {
    setFoodInput(value)
    const matchedFood = data.foods.find((food) => food.name.toLowerCase() === value.trim().toLowerCase())
    if (matchedFood) {
      setMealForm((current) => ({ ...current, foodId: matchedFood.id }))
    }
  }

  async function handleMealSubmit(event) {
    event.preventDefault()
    if (!mealForm.date || !mealForm.foodId || !mealForm.grams) return

    try {
      await addMealItem({
        date: mealForm.date,
        mealName: mealForm.mealName,
        foodId: mealForm.foodId,
        grams: mealForm.grams,
      })
      await refreshData()
    } catch (error) {
      setSyncError(error.message ?? 'Could not save meal item.')
      return
    }

    setMealForm((current) => ({ ...current, grams: '' }))
    setFoodInput(foodsById[mealForm.foodId]?.name ?? '')
  }

  async function handleWorkoutSubmit(event) {
    event.preventDefault()
    if (!workoutForm.date || !workoutForm.exercise.trim()) return

    const nextExercise = {
      id: crypto.randomUUID(),
      exercise: workoutForm.exercise.trim(),
      sets: workoutForm.sets,
      reps: workoutForm.reps,
      weight: workoutForm.weight,
      pain: workoutForm.pain,
      formNote: workoutForm.formNote,
    }

    try {
      await addWorkoutEntry({
        date: workoutForm.date,
        sessionNotes: workoutForm.sessionNotes,
        exercise: nextExercise,
      })
      await refreshData()
    } catch (error) {
      setSyncError(error.message ?? 'Could not save workout entry.')
      return
    }

    setWorkoutForm((current) => ({
      ...current,
      exercise: '',
      sets: '',
      reps: '',
      weight: '',
      pain: '',
      formNote: '',
    }))
  }

  function openFoodLibrary() {
    setNutritionView('library')
  }

  function openFoodCreate() {
    setNutritionView('create')
  }

  function selectFoodForMeal(food) {
    setMealForm((current) => ({ ...current, foodId: food.id }))
    setFoodInput(food.name)
    setNutritionView('main')
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-32 pt-4 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
      <TopBar
        activeTab={activeTab}
        selectedDate={selectedDate}
        onDateChange={handleSelectedDateChange}
        onTabChange={handleTabChange}
      />
      {syncError ? (
        <div className="mt-4 rounded-[20px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {syncError}
        </div>
      ) : null}
      {isSyncing ? (
        <div className="mt-4 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Syncing with Supabase...
        </div>
      ) : null}

      {activeTab === 'overview' ? (
        <section className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="panel p-6 sm:p-8">
              <SectionHeader eyebrow="Tonight check" title="Before sleep dashboard" />
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                <StatusPill label="Diet complete" ok={beforeSleepChecks.diet} />
                <StatusPill label="Workout complete" ok={beforeSleepChecks.workout} />
                <StatusPill label="Weight tracking complete" ok={beforeSleepChecks.weight} />
                <div className="rounded-[24px] border border-stone-200 bg-stone-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.25em] text-stone-500">Weight movement</p>
                  <p className="mt-2 text-2xl font-semibold text-stone-900">
                    {todayWeight ? `${formatNumber(todayWeight, 1)} kg ${getWeightArrow(weightDelta)}` : 'No weigh-in'}
                  </p>
                  <p className="mt-1 text-sm text-stone-500">
                    {previousWeight ? `${weightDelta >= 0 ? '+' : ''}${formatNumber(weightDelta, 1)} kg vs yesterday` : 'Need yesterday log for comparison'}
                  </p>
                </div>
              </div>
            </div>

            <div className="panel p-6 sm:p-8">
              <SectionHeader eyebrow="Today" title="Workout and progress" />
              <div className="mt-5 grid gap-3">
                <InfoCard
                  label="Today's workout"
                  value={todaysWorkout ? `${todaysWorkout.exercises.length} exercises logged` : 'No workout logged yet'}
                  hint={todaysWorkout?.exercises[0]?.exercise ?? 'Add a workout before the day ends.'}
                />
                <InfoCard
                  label="Today's nutrition"
                  value={`${Math.round(todayTotals.calories)} / ${data.profile.targetCalories} kcal`}
                  hint={`Protein ${Math.round(todayTotals.protein)}g • Carbs ${Math.round(todayTotals.carbs)}g • Fat ${Math.round(todayTotals.fat)}g`}
                />
              </div>
            </div>
          </div>

          <div className="panel p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader eyebrow="Date range" title="Multi-day dashboard" />
              <div className="flex flex-wrap gap-2">
                {[7, 14, 30].map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setDashboardRange(range)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold ${
                      dashboardRange === range ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    Last {range} days
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              <ChartCard
                title="Weight chart"
                subtitle="Bodyweight across the selected date range"
                path={weightChartPath}
                points={rangeWeightPoints}
                valueKey="value"
                formatter={(point) => (point.hasData ? `${formatNumber(point.value, 1)} kg` : 'No data')}
                stroke="url(#weightGradient)"
                fillCircle="#fef3c7"
              />
              <ChartCard
                title="Calories per day"
                subtitle="Spot large drops or jumps in food intake"
                path={calorieChartPath}
                points={calorieDailyPoints}
                valueKey="calories"
                formatter={(point) => `${Math.round(point.calories)} kcal`}
                stroke="url(#calorieGradient)"
                fillCircle="#d1fae5"
              />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-3">
              <div className="rounded-[24px] border border-stone-200 bg-stone-50 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-stone-500">Calorie alerts</p>
                <div className="mt-4 space-y-3">
                  {calorieAlerts.length === 0 ? (
                    <p className="text-sm text-stone-600">No major calorie spikes or drops in this range.</p>
                  ) : (
                    calorieAlerts.slice(0, 5).map((alert) => (
                      <div key={alert.date} className="rounded-2xl bg-white px-4 py-3 text-sm text-stone-700">
                        <span className="font-semibold text-stone-900">{alert.date}</span>
                        {' • '}
                        {alert.label}
                        {' '}
                        {alert.diff > 0 ? '+' : ''}
                        {Math.round(alert.diff)} kcal
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-[24px] border border-stone-200 bg-stone-50 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-stone-500">Log habit</p>
                <p className="mt-3 text-3xl font-semibold text-stone-900">{missedDays.length}</p>
                <p className="mt-1 text-sm text-stone-600">days missed in this range</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {missedDays.length === 0 ? (
                    <span className="rounded-full bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-700">
                      No fully missed days
                    </span>
                  ) : (
                    missedDays.slice(0, 8).map((date) => (
                      <span key={date} className="rounded-full bg-white px-3 py-2 text-sm font-medium text-stone-700">
                        {date}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-[24px] border border-stone-200 bg-stone-50 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-stone-500">Consistency</p>
                <div className="mt-4 grid gap-3">
                  <InfoCard label="Workout streak" value={`${workoutStreak} days`} hint="Based on your recent workout logs" compact />
                  <InfoCard label="Weight streak" value={`${weightStreak} days`} hint="Based on consecutive weigh-ins" compact />
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === 'weight' ? (
        <section className="mt-6 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="panel p-6 sm:p-8">
            <SectionHeader eyebrow="Daily log" title={editingWeightDate ? 'Edit weight log' : 'Add weight log'} />
            <form className="mt-6 grid gap-4" onSubmit={handleWeightSubmit}>
              <div>
                <label className="label" htmlFor="weight-date">Date</label>
                <input
                  id="weight-date"
                  className="field"
                  type="date"
                  value={weightForm.date}
                  onChange={(event) => setWeightForm((current) => ({ ...current, date: event.target.value }))}
                />
              </div>
              <div>
                <label className="label" htmlFor="weight-value">Weight (kg)</label>
                <input
                  id="weight-value"
                  className="field"
                  type="number"
                  min="0"
                  step="0.1"
                  value={weightForm.weight}
                  onChange={(event) => setWeightForm((current) => ({ ...current, weight: event.target.value }))}
                  placeholder="74.8"
                />
              </div>
              <button className="rounded-2xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-700">
                {editingWeightDate ? 'Update log' : 'Save weigh-in'}
              </button>
            </form>
          </div>

          <div className="panel p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader eyebrow="Past logs" title="Search and edit by date" />
              <input
                className="field sm:w-52"
                type="text"
                value={weightSearch}
                onChange={(event) => setWeightSearch(event.target.value)}
                placeholder="Search 2026-04"
              />
            </div>
            <div className="mt-6 space-y-3">
              {filteredWeightLogs.map((log) => (
                <div key={log.date} className="flex items-center justify-between rounded-[24px] border border-stone-200 bg-stone-50 px-4 py-4">
                  <div>
                    <p className="text-lg font-semibold text-stone-900">{log.date}</p>
                    <p className="text-sm text-stone-500">{formatNumber(log.weight, 1)} kg</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditWeight(log)}
                    className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-stone-700"
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === 'nutrition' ? (
        <>
          {nutritionView === 'main' ? (
            <section className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="panel p-6 sm:p-8">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <SectionHeader eyebrow="Today first" title="Today's macro progress" />
                  <div className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-700">
                    {Math.round(todayTotals.calories)} kcal today
                  </div>
                </div>
                <div className="mt-6 grid gap-4 md:grid-cols-4">
                  <MacroCard label="Calories" current={todayTotals.calories} target={data.profile.targetCalories} unit="kcal" />
                  <MacroCard label="Protein" current={todayTotals.protein} target={data.profile.targetProtein} unit="g" />
                  <MacroCard label="Carbs" current={todayTotals.carbs} target={data.profile.targetCarbs} unit="g" />
                  <MacroCard label="Fat" current={todayTotals.fat} target={data.profile.targetFat} unit="g" />
                </div>

                <form className="mt-6 grid gap-4 rounded-[24px] bg-stone-100/80 p-4" onSubmit={handleMealSubmit}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <InputField label="Date" type="date" value={mealForm.date} onChange={(value) => setMealForm((current) => ({ ...current, date: value }))} />
                    <div>
                      <label className="label" htmlFor="meal-name">Meal</label>
                      <select
                        id="meal-name"
                        className="field"
                        value={mealForm.mealName}
                        onChange={(event) => setMealForm((current) => ({ ...current, mealName: event.target.value }))}
                      >
                        {mealOptions.map((meal) => (
                          <option key={meal} value={meal}>{meal}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="label" htmlFor="food-autocomplete">Food item</label>
                    <input
                      id="food-autocomplete"
                      list="food-options"
                      className="field"
                      value={foodInput}
                      onChange={(event) => handleFoodAutocompleteChange(event.target.value)}
                      placeholder="Type oats, idli, biryani, paneer..."
                    />
                    <datalist id="food-options">
                      {foodMatches.map((food) => (
                        <option key={food.id} value={food.name} />
                      ))}
                    </datalist>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto]">
                    <InputField label="Amount (g)" type="number" value={mealForm.grams} onChange={(value) => setMealForm((current) => ({ ...current, grams: value }))} placeholder="60" />
                    <button type="button" onClick={openFoodLibrary} className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-stone-700">
                      Food library
                    </button>
                    <button type="button" onClick={openFoodCreate} className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-stone-700">
                      Add food
                    </button>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                    Amounts are scaled to any grams you enter. `60g oats` uses 60% of the 100g nutrition values.
                  </div>

                  <button className="rounded-2xl bg-pine px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800">
                    Add meal item
                  </button>
                </form>
              </div>

              <div className="panel p-6 sm:p-8">
                <SectionHeader eyebrow="Selected day" title={`Meals for ${selectedDate}`} />
                <div className="mt-6 space-y-4">
                  {detailedMeals.length === 0 ? (
                    <EmptyState title="No meals yet" description="Add food to start tracking calories and macros for this date." />
                  ) : (
                    detailedMeals.map((meal) => (
                      <article key={meal.id} className="rounded-[24px] border border-stone-200 bg-stone-50 p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-xl font-semibold text-stone-900">{meal.mealName}</h3>
                            <p className="text-sm text-stone-500">{meal.items.length} items</p>
                          </div>
                          <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-stone-700">
                            {Math.round(meal.totals.calories)} kcal
                          </span>
                        </div>
                        <div className="mt-4 space-y-3">
                          {meal.items.map((item) => (
                            <div key={item.id} className="rounded-2xl bg-white p-3 text-sm text-stone-600">
                              <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-stone-900">{item.name}</p>
                                <p>{item.grams} g</p>
                              </div>
                              <p className="mt-1">{Math.round(item.calories)} kcal • P {formatNumber(item.protein, 1)} • C {formatNumber(item.carbs, 1)} • F {formatNumber(item.fat, 1)}</p>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            </section>
          ) : null}

          {nutritionView === 'library' ? (
            <section className="mt-6">
              <div className="panel p-6 sm:p-8">
                <BackHeader title="Food library" onBack={() => setNutritionView('main')} actionLabel="Add custom food" onAction={openFoodCreate} />
                <div className="mt-6">
                  <input
                    className="field"
                    value={foodSearch}
                    onChange={(event) => setFoodSearch(event.target.value)}
                    placeholder="Search oats, chapati, biryani, paneer..."
                  />
                </div>
                <div className="mt-6 grid gap-4 lg:grid-cols-2">
                  {filteredFoodLibrary.map((food) => {
                    const usage = foodUsageMap[food.id]
                    return (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => selectFoodForMeal(food)}
                        className="rounded-[24px] border border-stone-200 bg-stone-50 p-4 text-left transition hover:bg-white"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-lg font-semibold text-stone-900">{food.name}</p>
                            <p className="text-sm text-stone-500">{food.category} • {food.cuisine}</p>
                          </div>
                          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-600">
                            {Math.round(food.calories)} kcal
                          </span>
                        </div>
                        <p className="mt-3 text-sm text-stone-600">
                          P {formatNumber(food.protein, 1)} • C {formatNumber(food.carbs, 1)} • F {formatNumber(food.fat, 1)} per 100g
                        </p>
                        <p className="mt-2 text-xs font-medium text-amber-700">
                          {usage ? `Used ${usage.count} times, last on ${usage.lastDate}` : 'No usage yet'}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </section>
          ) : null}

          {nutritionView === 'create' ? (
            <section className="mt-6">
              <div className="panel p-6 sm:p-8">
                <BackHeader title="Add food item" onBack={() => setNutritionView('main')} />
                <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={handleFoodSubmit}>
                  <div className="sm:col-span-2">
                    <InputField label="Food name" value={foodForm.name} onChange={(value) => setFoodForm((current) => ({ ...current, name: value }))} placeholder="Paneer tikka" />
                  </div>
                  <NumberField id="food-calories" label="Calories / 100g" value={foodForm.calories} onChange={(value) => setFoodForm((current) => ({ ...current, calories: value }))} />
                  <NumberField id="food-protein" label="Protein / 100g" value={foodForm.protein} onChange={(value) => setFoodForm((current) => ({ ...current, protein: value }))} />
                  <NumberField id="food-carbs" label="Carbs / 100g" value={foodForm.carbs} onChange={(value) => setFoodForm((current) => ({ ...current, carbs: value }))} />
                  <NumberField id="food-fat" label="Fat / 100g" value={foodForm.fat} onChange={(value) => setFoodForm((current) => ({ ...current, fat: value }))} />
                  <InputField label="Category" value={foodForm.category} onChange={(value) => setFoodForm((current) => ({ ...current, category: value }))} placeholder="Protein" />
                  <InputField label="Cuisine tag" value={foodForm.cuisine} onChange={(value) => setFoodForm((current) => ({ ...current, cuisine: value }))} placeholder="Hyderabad" />
                  <button className="rounded-2xl bg-amber-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-amber-700 sm:col-span-2">
                    Save food item
                  </button>
                </form>
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {activeTab === 'training' ? (
        <section className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-6">
            <div className="panel p-6 sm:p-8">
              <SectionHeader eyebrow="Consistency" title="Workout streak and continuity" />
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                <InfoCard label="Current streak" value={`${workoutStreak} days`} hint="Consecutive workout-log days" compact />
                <InfoCard label="Total logs" value={`${data.workouts.length}`} hint="Saved training sessions" compact />
              </div>
            </div>

            <div className="panel p-6 sm:p-8">
              <SectionHeader eyebrow="Daily log" title="Add workout entry" />
              <form className="mt-6 grid gap-4" onSubmit={handleWorkoutSubmit}>
                <InputField label="Date" type="date" value={workoutForm.date} onChange={(value) => setWorkoutForm((current) => ({ ...current, date: value }))} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField label="Exercise" value={workoutForm.exercise} onChange={(value) => setWorkoutForm((current) => ({ ...current, exercise: value }))} />
                  <InputField label="Weight used" value={workoutForm.weight} onChange={(value) => setWorkoutForm((current) => ({ ...current, weight: value }))} placeholder="70 kg" />
                  <InputField label="Sets" value={workoutForm.sets} onChange={(value) => setWorkoutForm((current) => ({ ...current, sets: value }))} placeholder="4" />
                  <InputField label="Reps" value={workoutForm.reps} onChange={(value) => setWorkoutForm((current) => ({ ...current, reps: value }))} placeholder="8-10" />
                </div>
                <TextAreaField label="Pain or issue" value={workoutForm.pain} onChange={(value) => setWorkoutForm((current) => ({ ...current, pain: value }))} placeholder="Knee felt unstable on lunges" />
                <TextAreaField label="Form mistake or doubt" value={workoutForm.formNote} onChange={(value) => setWorkoutForm((current) => ({ ...current, formNote: value }))} placeholder="Need to check elbow path on rows" />
                <TextAreaField label="Session notes" value={workoutForm.sessionNotes} onChange={(value) => setWorkoutForm((current) => ({ ...current, sessionNotes: value }))} placeholder="Strong pump, low sleep, good energy, etc." />
                <button className="rounded-2xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-700">
                  Save workout entry
                </button>
              </form>
            </div>
          </div>

          <div className="panel p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeader eyebrow="Training notes" title="Search by date" />
              <input
                className="field sm:w-52"
                type="text"
                value={trainingSearchDate}
                onChange={(event) => setTrainingSearchDate(event.target.value)}
                placeholder="Search 2026-04"
              />
            </div>
            <div className="mt-6 space-y-4">
              {filteredTrainingLogs.length === 0 ? (
                <EmptyState title="No training notes found" description="Try another date or add a workout log." />
              ) : (
                filteredTrainingLogs.map((workout) => (
                  <article key={workout.date} className="rounded-[24px] border border-stone-200 bg-stone-50 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-semibold text-stone-900">{workout.date}</h3>
                      <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-stone-600">
                        {workout.exercises.length} exercises
                      </span>
                    </div>
                    <div className="mt-4 space-y-3">
                      {workout.exercises.map((exercise) => (
                        <div key={exercise.id} className="rounded-2xl bg-white p-4 shadow-sm">
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-lg font-semibold text-stone-900">{exercise.exercise}</p>
                            <p className="text-sm text-stone-500">{exercise.sets} sets • {exercise.reps} reps • {exercise.weight}</p>
                          </div>
                          <p className="mt-2 text-sm text-rose-700">{exercise.pain || 'No pain noted.'}</p>
                          <p className="mt-1 text-sm text-stone-600">{exercise.formNote || 'No form note added.'}</p>
                        </div>
                      ))}
                    </div>
                    {workout.sessionNotes ? (
                      <div className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm leading-7 text-stone-600">
                        {workout.sessionNotes}
                      </div>
                    ) : null}
                  </article>
                ))
              )}
            </div>
          </div>
        </section>
      ) : null}

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/92 px-3 pb-[calc(env(safe-area-inset-bottom)+0.65rem)] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-2">
          {tabItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-semibold transition ${
                activeTab === tab.id ? 'bg-stone-900 text-white' : 'text-stone-500 hover:bg-stone-100'
              }`}
            >
              <TabIcon icon={tab.icon} active={activeTab === tab.id} />
              <span>{tab.shortLabel}</span>
            </button>
          ))}
        </div>
      </nav>
    </main>
  )
}

function TopBar({ activeTab, selectedDate, onDateChange, onTabChange }) {
  return (
    <section className="panel px-5 py-5 sm:px-6 sm:py-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-700">BulkEngine</p>
          <h1 className="mt-3 text-3xl leading-tight text-stone-900 sm:text-4xl">
            {tabItems.find((tab) => tab.id === activeTab)?.label}
          </h1>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input className="field min-w-0 sm:w-48" type="date" value={selectedDate} onChange={(event) => onDateChange(event.target.value)} />
          <div className="hidden flex-wrap gap-2 lg:flex">
            {tabItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  activeTab === tab.id ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function SectionHeader({ eyebrow, title }) {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.25em] text-stone-500">{eyebrow}</p>
      <h2 className="mt-2 text-3xl text-stone-900">{title}</h2>
    </div>
  )
}

function BackHeader({ title, onBack, actionLabel, onAction }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full bg-stone-100 px-4 py-2 text-sm font-semibold text-stone-700"
        >
          <span aria-hidden="true">←</span>
          <span>Back to macros</span>
        </button>
        <h2 className="text-3xl text-stone-900">{title}</h2>
      </div>
      {actionLabel ? (
        <button type="button" onClick={onAction} className="rounded-full bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-800">
          {actionLabel}
        </button>
      ) : null}
    </div>
  )
}

function StatusPill({ label, ok }) {
  return (
    <div className={`rounded-[24px] border p-4 ${ok ? 'border-emerald-200 bg-emerald-50' : 'border-stone-200 bg-stone-50'}`}>
      <p className={`text-lg font-semibold ${ok ? 'text-emerald-700' : 'text-stone-700'}`}>{label}</p>
      <p className="mt-1 text-sm text-stone-500">{ok ? 'Complete' : 'Pending'}</p>
    </div>
  )
}

function InfoCard({ label, value, hint, compact = false }) {
  return (
    <div className={`rounded-[24px] border border-stone-200 bg-stone-50 ${compact ? 'p-4' : 'p-5'}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-stone-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-stone-900">{value}</p>
      <p className="mt-1 text-sm text-stone-500">{hint}</p>
    </div>
  )
}

function MacroCard({ label, current, target, unit }) {
  const progress = Math.min((current / Math.max(target, 1)) * 100, 100)
  return (
    <div className="rounded-[24px] border border-stone-200 bg-stone-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-stone-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-stone-900">
        {Math.round(current)}
        <span className="ml-1 text-base font-medium text-stone-500">{unit}</span>
      </p>
      <p className="text-sm text-stone-500">Target {target} {unit}</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
        <div className="h-full rounded-full bg-stone-900" style={{ width: `${progress}%` }} />
      </div>
    </div>
  )
}

function ChartCard({ title, subtitle, path, points, valueKey, formatter, stroke, fillCircle }) {
  const validValues = points.filter((point) => point[valueKey] > 0).map((point) => point[valueKey])
  const min = validValues.length ? Math.min(...validValues) : 0
  const max = validValues.length ? Math.max(...validValues) : 1
  const range = max - min || 1

  return (
    <div className="rounded-[24px] border border-stone-200 bg-stone-50 p-4">
      <p className="text-lg font-semibold text-stone-900">{title}</p>
      <p className="mt-1 text-sm text-stone-500">{subtitle}</p>
      <div className="mt-4 overflow-hidden rounded-[24px] bg-stone-950 px-4 py-4 text-white">
        <svg viewBox="0 0 560 220" className="h-56 w-full">
          <defs>
            <linearGradient id="weightGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f6b677" />
              <stop offset="100%" stopColor="#6ee7b7" />
            </linearGradient>
            <linearGradient id="calorieGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#93c5fd" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((line) => (
            <line
              key={line}
              x1="22"
              x2="538"
              y1={22 + line * 44}
              y2={22 + line * 44}
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="4 8"
            />
          ))}
          <path d={path} fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          {points.map((point, index) => {
            if (point[valueKey] <= 0) return null
            const x = 22 + (index * (560 - 44)) / Math.max(points.length - 1, 1)
            const y = 220 - 22 - ((point[valueKey] - min) / range) * (220 - 44)
            return (
              <g key={point.date}>
                <circle cx={x} cy={y} r="5" fill={fillCircle} stroke="#1c1917" strokeWidth="2" />
                <text x={x} y="210" textAnchor="middle" fontSize="10" fill="rgba(255,255,255,0.68)">
                  {point.date.slice(5)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {points.slice(-3).map((point) => (
          <div key={point.date} className="rounded-2xl bg-white px-4 py-3 text-sm text-stone-600">
            <p className="font-semibold text-stone-900">{point.date}</p>
            <p>{formatter(point)}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function InputField({ label, value, onChange, type = 'text', placeholder }) {
  const id = label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} className="field" type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  )
}

function NumberField({ id, label, value, onChange }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} className="field" type="number" min="0" step="0.1" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function TextAreaField({ label, value, onChange, placeholder }) {
  const id = label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <textarea id={id} className="field min-h-28 resize-y" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  )
}

function EmptyState({ title, description }) {
  return (
    <div className="rounded-[24px] border border-dashed border-stone-300 bg-stone-50 px-5 py-8 text-center">
      <p className="text-lg font-semibold text-stone-900">{title}</p>
      <p className="mt-2 text-sm leading-7 text-stone-500">{description}</p>
    </div>
  )
}

function TabIcon({ icon, active }) {
  const color = active ? 'currentColor' : '#78716c'
  if (icon === 'grid') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={color} strokeWidth="1.8">
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </svg>
    )
  }

  if (icon === 'trend') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 16l4-4 4 2 6-7" />
        <path d="M18 7h2v2" />
      </svg>
    )
  }

  if (icon === 'meal') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 5v8" />
        <path d="M7 5v8" />
        <path d="M10 5v8" />
        <path d="M7 13v6" />
        <path d="M15 5c0 2.6 0 5.2 5 6v8" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 20V9" />
      <path d="M18 20V4" />
      <path d="M6 9c0-2 1.5-4 3.5-4S13 7 13 9" />
      <path d="M11 20V9" />
      <path d="M18 10h-4" />
    </svg>
  )
}

export default App

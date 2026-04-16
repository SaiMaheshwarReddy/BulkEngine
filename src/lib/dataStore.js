import { seededFoods } from './foodLibrary'
import { isSupabaseConfigured, supabase } from './supabase'

export const STORAGE_KEY = 'bulkengine-data-v4'

export const defaultProfile = {
  targetCalories: 3200,
  targetProtein: 180,
  targetCarbs: 380,
  targetFat: 85,
}

export const emptyData = {
  profile: defaultProfile,
  weightLogs: [],
  foods: seededFoods,
  meals: [],
  workouts: [],
}

function writeCache(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function loadCachedData() {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return emptyData

  try {
    const parsed = JSON.parse(stored)
    return {
      profile: parsed.profile ?? defaultProfile,
      weightLogs: parsed.weightLogs ?? [],
      foods: parsed.foods?.length ? parsed.foods : seededFoods,
      meals: parsed.meals ?? [],
      workouts: parsed.workouts ?? [],
    }
  } catch {
    return emptyData
  }
}

async function ensureDefaultFoods() {
  const rows = seededFoods.map((food) => ({
    name: food.name,
    calories: food.calories,
    protein: food.protein,
    carbs: food.carbs,
    fat: food.fat,
    category: food.category,
    cuisine: food.cuisine,
  }))
  const { error } = await supabase.from('foods').upsert(rows, { onConflict: 'name' })
  if (error) throw error
}

async function ensureDefaultProfile() {
  const { error } = await supabase
    .from('profile_settings')
    .upsert(
      {
        id: 'default',
        target_calories: defaultProfile.targetCalories,
        target_protein: defaultProfile.targetProtein,
        target_carbs: defaultProfile.targetCarbs,
        target_fat: defaultProfile.targetFat,
      },
      { onConflict: 'id' },
    )
  if (error) throw error
}

function normalizeRemoteData({ profileRow, foodRows, mealRows, weightRows, workoutRows }) {
  return {
    profile: profileRow
      ? {
          targetCalories: profileRow.target_calories,
          targetProtein: profileRow.target_protein,
          targetCarbs: profileRow.target_carbs,
          targetFat: profileRow.target_fat,
        }
      : defaultProfile,
    weightLogs: (weightRows ?? []).map((row) => ({
      date: row.date,
      weight: Number(row.weight),
    })),
    foods: (foodRows ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      calories: Number(row.calories),
      protein: Number(row.protein),
      carbs: Number(row.carbs),
      fat: Number(row.fat),
      category: row.category,
      cuisine: row.cuisine,
    })),
    meals: (mealRows ?? []).map((row) => ({
      id: row.id,
      date: row.date,
      mealName: row.meal_name,
      items: (row.meal_items ?? []).map((item) => ({
        id: item.id,
        foodId: item.food_id,
        grams: Number(item.grams),
      })),
    })),
    workouts: (workoutRows ?? []).map((row) => ({
      id: row.id,
      date: row.date,
      sessionNotes: row.session_notes ?? '',
      exercises: (row.workout_exercises ?? []).map((exercise) => ({
        id: exercise.id,
        exercise: exercise.exercise,
        sets: exercise.sets ?? '',
        reps: exercise.reps ?? '',
        weight: exercise.weight_used ?? '',
        pain: exercise.pain ?? '',
        formNote: exercise.form_note ?? '',
      })),
    })),
  }
}

export async function fetchAppData() {
  if (!isSupabaseConfigured) {
    return loadCachedData()
  }

  await ensureDefaultProfile()

  const [profileResult, foodResult, mealResult, weightResult, workoutResult] = await Promise.all([
    supabase.from('profile_settings').select('*').eq('id', 'default').single(),
    supabase.from('foods').select('*').order('name'),
    supabase
      .from('meals')
      .select('id,date,meal_name,meal_items(id,food_id,grams)')
      .order('date', { ascending: false })
      .order('meal_name'),
    supabase.from('weight_logs').select('*').order('date', { ascending: false }),
    supabase
      .from('workouts')
      .select('id,date,session_notes,workout_exercises(id,exercise,sets,reps,weight_used,pain,form_note)')
      .order('date', { ascending: false }),
  ])

  if (profileResult.error) throw profileResult.error
  if (foodResult.error) throw foodResult.error
  if (mealResult.error) throw mealResult.error
  if (weightResult.error) throw weightResult.error
  if (workoutResult.error) throw workoutResult.error

  if (!foodResult.data?.length) {
    await ensureDefaultFoods()
    return fetchAppData()
  }

  const normalized = normalizeRemoteData({
    profileRow: profileResult.data,
    foodRows: foodResult.data,
    mealRows: mealResult.data,
    weightRows: weightResult.data,
    workoutRows: workoutResult.data,
  })

  writeCache(normalized)
  return normalized
}

export async function saveWeightLog({ date, weight }) {
  const { error } = await supabase.from('weight_logs').upsert({ date, weight }, { onConflict: 'date' })
  if (error) throw error
}

export async function createFoodItem(food) {
  const { error } = await supabase.from('foods').upsert(
    {
      name: food.name.trim(),
      calories: Number(food.calories) || 0,
      protein: Number(food.protein) || 0,
      carbs: Number(food.carbs) || 0,
      fat: Number(food.fat) || 0,
      category: food.category.trim() || 'Custom',
      cuisine: food.cuisine.trim() || 'Custom',
    },
    { onConflict: 'name' },
  )
  if (error) throw error
}

export async function addMealItem({ date, mealName, foodId, grams }) {
  const mealUpsert = await supabase
    .from('meals')
    .upsert({ date, meal_name: mealName }, { onConflict: 'date,meal_name' })
    .select('id')
    .single()
  if (mealUpsert.error) throw mealUpsert.error

  const { error } = await supabase.from('meal_items').insert({
    meal_id: mealUpsert.data.id,
    food_id: foodId,
    grams: Number(grams),
  })
  if (error) throw error
}

export async function addWorkoutEntry({ date, sessionNotes, exercise }) {
  const workoutUpsert = await supabase
    .from('workouts')
    .upsert({ date, session_notes: sessionNotes ?? '' }, { onConflict: 'date' })
    .select('id')
    .single()
  if (workoutUpsert.error) throw workoutUpsert.error

  const { error: updateError } = await supabase
    .from('workouts')
    .update({ session_notes: sessionNotes ?? '' })
    .eq('id', workoutUpsert.data.id)
  if (updateError) throw updateError

  const { error } = await supabase.from('workout_exercises').insert({
    workout_id: workoutUpsert.data.id,
    exercise: exercise.exercise,
    sets: exercise.sets,
    reps: exercise.reps,
    weight_used: exercise.weight,
    pain: exercise.pain,
    form_note: exercise.formNote,
  })
  if (error) throw error
}

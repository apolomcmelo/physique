import { User } from '../../entities/User';
import { WeightRecord } from '../../entities/WeightRecord';
import { WorkoutSession } from '../../entities/WorkoutSession';
import { Exam } from '../../entities/Exam';
import { MealConsumption } from '../../entities/MealConsumption';
import { FoodItem } from '../../entities/FoodItem';
import { formatFoodNutritionForPrompt } from '../food/FormatFoodNutrition';
import {
    buildGoalSection,
    buildProfileSection,
    CLOSING_REMINDER,
    OUTPUT_FORMAT_SECTION,
} from './PromptSections';

export function generateReviewPrompt(
    user: User,
    weightHistory: WeightRecord[],
    workoutSessions: WorkoutSession[],
    exams: Exam[],
    mealConsumptions: MealConsumption[],
    foodItems: FoodItem[],
): string {
    const sortedWeight = [...weightHistory].sort(
        (a, b) => b.recordedAt.getTime() - a.recordedAt.getTime(),
    );

    const weightHistorySummary = sortedWeight
        .map((w) => {
            const readings = [
                w.weightKg !== null ? `${w.weightKg}kg` : null,
                w.bodyFatPercentage !== null ? `${w.bodyFatPercentage}% body fat` : null,
                w.proteinPercentage !== null ? `${w.proteinPercentage}% protein` : null,
            ].filter((reading) => reading !== null);
            return `- ${w.recordedAt.toISOString().split('T')[0]}: ${readings.join(', ')}`;
        })
        .join('\n');

    const last7Sessions = [...workoutSessions]
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
        .slice(0, 7);

    const sessionsSummary = last7Sessions.length > 0
        ? last7Sessions
            .map((s) => {
                const duration =
                    s.finishedAt
                        ? Math.round((s.finishedAt.getTime() - s.startedAt.getTime()) / 60000)
                        : null;
                return (
                    `- ${s.startedAt.toISOString().split('T')[0]}: Workout ID ${s.workoutId}, ` +
                    `${s.sets.length} sets completed` +
                    (duration != null ? `, ${duration} min` : '')
                );
            })
            .join('\n')
        : 'No workout sessions recorded.';

    const mealConsumptionSummary = mealConsumptions.length > 0
        ? [...mealConsumptions]
            .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
            .map((e) => `- ${e.recordedAt.toISOString()} | ${e.status === 'consumed' ? 'Consumed' : 'Skipped'} | ${e.activity}: ${e.description}${e.notes ? ` (notes: ${e.notes})` : ''}`)
            .join('\n')
        : 'No actual meal consumption or skipped-meal records.';

    const examsSummary = exams.length > 0
        ? exams
            .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
            .map((e) => `- ${e.title} (${e.uploadedAt.toISOString().split('T')[0]})`)
            .join('\n')
        : 'No exams available.';

    const foodSummary = foodItems
        .filter((food) => food.availableForPlanning)
        .map(formatFoodNutritionForPrompt)
        .join('\n');

    return `You are a professional nutritionist and personal trainer reviewing the current plan for the following user. Analyze their progress and suggest improvements.

${buildGoalSection(user)}

${buildProfileSection(user, weightHistory)}

## Weight History
${weightHistorySummary || 'No weight records available.'}

## Workout History (Last 7 Sessions)
${sessionsSummary}

## Actual Meal Consumption
${mealConsumptionSummary}

## Medical Exams
${examsSummary}

## Food Items (Nutritional Data)
${foodSummary || 'No food items registered.'}

## Task
Based on the user's progress toward the goal and the current plan:
1. Evaluate the effectiveness of the current nutrition and workout plan against the full objective, not only the weight trend.
2. Identify areas of improvement.
3. Provide an updated 7-day combined meal and workout plan, in the format described under Output Format.
4. Highlight key observations, adjustments made, and recommendations for the user's progress.

${OUTPUT_FORMAT_SECTION}

${CLOSING_REMINDER}`;
}

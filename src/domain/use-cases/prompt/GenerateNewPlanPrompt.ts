import { User } from '../../entities/User';
import { WeightRecord } from '../../entities/WeightRecord';
import { Exam } from '../../entities/Exam';
import { FoodItem } from '../../entities/FoodItem';
import { formatFoodNutritionForPrompt } from '../food/FormatFoodNutrition';
import {
    buildGoalSection,
    buildProfileSection,
    CLOSING_REMINDER,
    OUTPUT_FORMAT_SECTION,
} from './PromptSections';

export function generateNewPlanPrompt(
    user: User,
    weightRecords: WeightRecord[],
    exams: Exam[],
    foodItems: FoodItem[],
): string {
    const lastThreeExams = exams
        .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
        .slice(0, 3);

    const foodSummary = foodItems
        .filter((food) => food.availableForPlanning)
        .map(
            formatFoodNutritionForPrompt,
        )
        .join('\n');

    const examsSummary = lastThreeExams.length > 0
        ? lastThreeExams.map((e) => `- ${e.title} (${e.uploadedAt.toISOString().split('T')[0]})`).join('\n')
        : 'No exams available.';

    return `You are a professional nutritionist and personal trainer. Create a complete personalized nutrition and workout plan for the following user.

${buildGoalSection(user)}

${buildProfileSection(user, weightRecords)}

## Recent Medical Exams (last 3)
${examsSummary}

## Available Food Items (Nutritional Data)
${foodSummary || 'No food items registered.'}

## Task
Based on the user's goal, profile, and available food items, create:
1. A 7-day combined meal and workout plan, in the format described under Output Format.
2. Key recommendations and observations.

${OUTPUT_FORMAT_SECTION}

${CLOSING_REMINDER}`;
}

package com.khamarbondhu.poultry.domain

import kotlin.math.roundToInt
import kotlin.math.roundToLong

enum class FeedStage { STARTER, GROWER, FINISHER, PRE_LAY, LAYER }

data class MetricResult(
    val valid: Boolean,
    val value: Double?,
    val unit: String,
    val formula: String,
    val missingReason: String? = null
)

data class FeedPlanCalculation(
    val valid: Boolean,
    val stage: FeedStage,
    val dailyPerBirdGrams: Int,
    val dailyTotalKg: Double,
    val periodTotalKg: Double,
    val waterLitresEstimate: Double,
    val estimatedCostMinor: Long,
    val basis: String,
    val missingReason: String? = null
)

object PoultryCalculator {

    fun calculateMortalityRate(totalMortality: Int, initialCount: Int): MetricResult {
        val formula = "(totalMortality / initialCount) * 100"
        if (initialCount <= 0) {
            return MetricResult(false, null, "%", formula, "Initial bird count must be > 0.")
        }
        if (totalMortality < 0) {
            return MetricResult(false, null, "%", formula, "Mortality cannot be negative.")
        }
        val pct = ((totalMortality.toDouble() / initialCount.toDouble()) * 100.0 * 100.0).roundToInt() / 100.0
        return MetricResult(true, pct, "%", formula)
    }

    fun calculateFcr(totalFeedKg: Double, totalLiveWeightGainKg: Double): MetricResult {
        val formula = "totalFeedConsumedKg / totalLiveWeightGainKg"
        if (totalFeedKg <= 0.0) {
            return MetricResult(false, null, "kg/kg", formula, "Feed consumed must be > 0 kg.")
        }
        if (totalLiveWeightGainKg <= 0.0) {
            return MetricResult(false, null, "kg/kg", formula, "Positive weight gain is required.")
        }
        val fcr = ((totalFeedKg / totalLiveWeightGainKg) * 100.0).roundToInt() / 100.0
        return MetricResult(true, fcr, "kg/kg", formula)
    }

    fun calculateAdg(prevGrams: Double, currGrams: Double, daysBetween: Int): MetricResult {
        val formula = "(currentWeightGrams - previousWeightGrams) / daysElapsed"
        if (daysBetween <= 0 || currGrams <= 0.0) {
            return MetricResult(false, null, "g/day", formula, "Two weight records on distinct dates required.")
        }
        val adg = (((currGrams - prevGrams) / daysBetween.toDouble()) * 10.0).roundToInt() / 10.0
        return MetricResult(true, adg, "g/day", formula)
    }

    fun calculateFeedPlan(
        purpose: String,
        ageDays: Int,
        birdCount: Int,
        periodDays: Int = 7,
        pricePerKgBdt: Double = 0.0
    ): FeedPlanCalculation {
        if (birdCount < 1 || ageDays < 0) {
            return FeedPlanCalculation(
                valid = false,
                stage = FeedStage.STARTER,
                dailyPerBirdGrams = 0,
                dailyTotalKg = 0.0,
                periodTotalKg = 0.0,
                waterLitresEstimate = 0.0,
                estimatedCostMinor = 0L,
                basis = "",
                missingReason = "Bird count must be >= 1 and age >= 0."
            )
        }

        val stage = when (purpose.lowercase()) {
            "layer" -> when {
                ageDays < 42 -> FeedStage.STARTER
                ageDays < 112 -> FeedStage.GROWER
                ageDays < 133 -> FeedStage.PRE_LAY
                else -> FeedStage.LAYER
            }
            "sonali", "native" -> when {
                ageDays <= 21 -> FeedStage.STARTER
                ageDays <= 49 -> FeedStage.GROWER
                else -> FeedStage.FINISHER
            }
            else -> when {
                ageDays <= 14 -> FeedStage.STARTER
                ageDays <= 28 -> FeedStage.GROWER
                else -> FeedStage.FINISHER
            }
        }

        val perBirdGrams = when (purpose.lowercase()) {
            "layer" -> when {
                ageDays <= 7 -> 15
                ageDays <= 21 -> 28
                ageDays <= 42 -> 45
                ageDays <= 112 -> 72
                ageDays <= 133 -> 90
                else -> 115
            }
            "sonali", "native" -> when {
                ageDays <= 7 -> 14
                ageDays <= 14 -> 24
                ageDays <= 28 -> 40
                ageDays <= 42 -> 56
                else -> 70
            }
            else -> when {
                ageDays <= 3 -> 18
                ageDays <= 7 -> 30
                ageDays <= 14 -> 56
                ageDays <= 21 -> 92
                ageDays <= 28 -> 128
                ageDays <= 35 -> 156
                else -> 165
            }
        }

        val safePeriod = periodDays.coerceIn(1, 365)
        val dailyKg = ((birdCount * perBirdGrams) / 1000.0 * 100.0).roundToInt() / 100.0
        val periodKg = (dailyKg * safePeriod * 100.0).roundToInt() / 100.0
        val waterL = (dailyKg * 2.0 * 10.0).roundToInt() / 10.0
        val priceMinor = if (pricePerKgBdt > 0) (pricePerKgBdt * 100.0).roundToLong() else 0L
        val costMinor = (periodKg * priceMinor).roundToLong()

        return FeedPlanCalculation(
            valid = true,
            stage = stage,
            dailyPerBirdGrams = perBirdGrams,
            dailyTotalKg = dailyKg,
            periodTotalKg = periodKg,
            waterLitresEstimate = waterL,
            estimatedCostMinor = costMinor,
            basis = "Indicative DLS / breed management range (not a growth guarantee; verify feed tag)."
        )
    }
}

const mongoose = require("mongoose")

const quizResultSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        storyId: {
            type: String,
            required: true,
            trim: true,
        },
        totalQuestions: {
            type: Number,
            required: true,
            min: 1,
            max: 50,
        },
        correctAnswers: {
            type: Number,
            required: true,
            min: 0,
        },
        incorrectAnswers: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    { timestamps: true }
)

const quizResultModel = mongoose.model("QuizResult", quizResultSchema)

module.exports = quizResultModel

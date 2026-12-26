const express = require('express');
const mongoose = require('mongoose')
const userModel = require('./model/user.schema')
const quizResultModel = require('./model/quiz-result.schema')
const { hash, compare } = require('bcrypt')
const jwt = require('jsonwebtoken')

const JWT_SECRET = process.env.JWT_SECRET || 'SECRET_KEY'
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000'

const connectDB = async () => {
    await mongoose.connect(process.env.MONGODB_URI)
    console.log('MongoDB connected')
}

const app = express()
app.use(express.json())
const port = process.env.PORT || 8080

// CORS middleware: lets the Next.js app (localhost:3000) call this API
app.use((req, res, next) => {
    const origin = req.headers.origin
    const allowed = origin === FRONTEND_URL || /^http:\/\/localhost:\d+$/.test(origin || '')
    if (allowed) res.header('Access-Control-Allow-Origin', origin)
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
})

// Auth middleware: checks "Authorization: Bearer <token>" and puts the user on req.user
const authMiddleware = (req, res, next) => {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : header
    if (!token) return res.status(401).json({ message: 'no token' })
    try {
        req.user = jwt.verify(token, JWT_SECRET)
        next()
    } catch (error) {
        res.status(401).json({ message: 'invalid token' })
    }
}

const createToken = (user) =>
    jwt.sign({ id: user._id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '1h' })

const publicUser = (user) => ({ _id: user._id, username: user.username, email: user.email })

connectDB()

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.post('/signup', async (req, res) => {
    const { username, email, password } = req.body
    if (!username || !email || !password) {
        return res.status(400).json({ message: 'username, email and password are required' })
    }

    const exists = await userModel.findOne({ email })
    if (exists) return res.status(409).json({ message: 'email already used' })

    const hashedPassword = await hash(password, 10)
    const user = await userModel.create({ username, email, password: hashedPassword })

    res.status(201).json({ token: createToken(user), user: publicUser(user) })
})

app.post('/login', async (req, res) => {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ message: 'email and password are required' })

    const user = await userModel.findOne({ email })
    if (!user) return res.status(401).json({ message: 'login denied' })

    const isReal = await compare(password, user.password)
    if (!isReal) return res.status(401).json({ message: 'login denied' })

    res.status(200).json({ token: createToken(user), user: publicUser(user) })
})

// current logged-in user (used by the frontend context)
app.get('/me', authMiddleware, async (req, res) => {
    const user = await userModel.findById(req.user.id)
    if (!user) return res.status(404).json({ message: 'user not found' })
    res.json(publicUser(user))
})

app.post('/quiz-results', authMiddleware, async (req, res) => {
    const { storyId, totalQuestions, correctAnswers, incorrectAnswers } = req.body || {}
    const validCounts = [totalQuestions, correctAnswers, incorrectAnswers].every(Number.isInteger)

    if (
        typeof storyId !== 'string' ||
        !storyId.trim() ||
        storyId.length > 100 ||
        !validCounts ||
        totalQuestions < 1 ||
        totalQuestions > 50 ||
        correctAnswers < 0 ||
        incorrectAnswers < 0 ||
        correctAnswers + incorrectAnswers !== totalQuestions
    ) {
        return res.status(400).json({ message: 'invalid quiz result' })
    }

    const result = await quizResultModel.create({
        userId: req.user.id,
        storyId: storyId.trim(),
        totalQuestions,
        correctAnswers,
        incorrectAnswers,
    })

    res.status(201).json({ id: result._id })
})

app.get('/quiz-results', authMiddleware, async (req, res) => {
    const results = await quizResultModel
        .find({ userId: req.user.id })
        .select('storyId totalQuestions correctAnswers incorrectAnswers createdAt')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()

    res.json(results)
})

app.get('/user', authMiddleware, async (req, res) => {
    const response = await userModel.find().select('-password')
    res.json(response)
})

app.get('/user/:userId', authMiddleware, async (req, res) => {
    const userId = req.params.userId
    try {
        const response = await userModel.findById(userId).select('-password')
        res.json(response)
    } catch (error) {
        res.status(400).json(error)
    }
})

// On Vercel the exported app runs as a serverless function; locally we start a server
if (!process.env.VERCEL) {
    app.listen(port, () => {
        console.log(`Example app listening on port ${port}`)
    })
}

module.exports = app

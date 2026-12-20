import express from 'express'
import registry from '../registry.js'
const app=express()
app.disable('x-powered-by')
app.use('/api',registry)
export default app

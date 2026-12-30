import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';
import analyticsRoutes from './routes/analytics.route.js';
import errorMiddleware from './middlewares/error.middleware.js';

dotenv.config();

const app = express();

app.use(express.json());
app.use(cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*'
}));

app.use("/api/v1/analytics", analyticsRoutes);

app.use(errorMiddleware);

const { MONGO_URI, JWT_SECRET, PORT = 5005 } = process.env;

if (!MONGO_URI || !JWT_SECRET) {
    console.error("MONGO_URI and JWT_SECRET must be set");
    process.exit(1);
}

mongoose.connect(MONGO_URI)
.then(()=> {
    console.log("MongoDB connected for Analytics");
    app.listen(PORT, ()=>{
        console.log(`Analytics service running on port ${PORT}`);
    });
})
.catch((err)=>{
    console.error("MongoDB connection error in analytics-service", err);
    process.exit(1);
});

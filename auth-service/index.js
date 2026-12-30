import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';
import errorMiddleware from './middleware/error.middleware.js';
import authRoutes from './routes/auth.route.js'


dotenv.config({
    path: "./.env"
});

const app = express();
app.use(cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*'
}));
app.use(express.json());
app.use('/api/v1/auth', authRoutes);
app.use(errorMiddleware);

const { MONGO_URI, JWT_SECRET, PORT = 5001 } = process.env;

if (!MONGO_URI || !JWT_SECRET) {
    console.error('MONGO_URI and JWT_SECRET must be set');
    process.exit(1);
}

mongoose.connect(MONGO_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully");
        app.listen(PORT, () =>
            console.log(`Auth Service running on port ${PORT}`)
        );
    })
    .catch(err => {
        console.error('Auth-MongoDB connection failed', err);
        process.exit(1);
    });
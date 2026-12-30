import express from 'express';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import orderRoutes from './routes/order.route.js';
import errorMiddleware from './middlewares/error.middleware.js';

dotenv.config();

const app = express();
app.use((req, res, next) => {
    const allowedOrigin = process.env.CORS_ORIGIN || '*';
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});
app.use(express.json());

app.use('/api/v1/orders', orderRoutes);
app.use(errorMiddleware);

const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
const port = process.env.PORT || 5003;

if (!mongoUri || !process.env.JWT_SECRET) {
    console.error("MONGO_URI (or MONGODB_URI) and JWT_SECRET must be set");
    process.exit(1);
}

mongoose.connect(mongoUri)
.then(()=>{
    console.log("MongoDB connected for orders");
    app.listen(port, ()=>{
        console.log(`Order service running on port ${port}`);
    });
})
.catch((err)=>{
    console.error("MongoDB connection error in order", err);
    process.exit(1);
});
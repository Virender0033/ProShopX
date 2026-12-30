import express from 'express';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import cors from 'cors';
import productRoutes from './routes/product.route.js'
import errorMiddleware from './middleware/error.middleware.js';

dotenv.config({
    path:"./.env"
});

const app = express();

app.use(cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*'
}));
app.use(express.json());
app.use(express.urlencoded({extended:true}));
app.use('/api/v1/products', productRoutes);
app.use(errorMiddleware);

const { MONGO_URI, JWT_SECRET, PORT = 5002 } = process.env;

if (!MONGO_URI || !JWT_SECRET) {
    console.error("MONGO_URI and JWT_SECRET must be set");
    process.exit(1);
}

mongoose.connect(MONGO_URI)
.then(()=>{
    console.log("MongoDB connected")
    app.listen(PORT, () =>{
        console.log(`product-service running on port ${PORT}`);
    });
})
.catch((err)=>{
    console.error("MongoDB error in product-service: ", err);
    process.exit(1);
});

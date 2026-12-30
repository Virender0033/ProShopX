import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";
import paymentRoutes from "./routes/payment.route.js";
import errorMiddleware from "./middlewares/error.middleware.js";
import logger from "./utils/logger.js";

dotenv.config();

const app = express();

app.use("/api/v1/payments/webhook/razorpay", express.raw({ type: "application/json" }));

app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : "*"
}));
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1/payments", paymentRoutes);

app.use(errorMiddleware);

const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
const port = process.env.PORT || 5004;

if (!mongoUri || !process.env.JWT_SECRET) {
  logger.error("MONGO_URI (or MONGODB_URI) and JWT_SECRET must be set");
  process.exit(1);
}

mongoose
  .connect(mongoUri)
  .then(() => {
    logger.info("MongoDB connected");
    app.listen(port, () => logger.info(`Payment service running on port ${port}`));
  })
  .catch((err) => {
    logger.error("MongoDB connection error: " + err.message);
    process.exit(1);
  });

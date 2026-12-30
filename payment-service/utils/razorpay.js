import Razorpay from "razorpay";
import crypto from "crypto";
import logger from "./logger.js";
import dotenv from 'dotenv';

dotenv.config();

const instance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

const createOrder = async ({ amount, currency = "INR", receipt, notes = {} }) => {
  return instance.orders.create({
    amount: Math.round(amount * 100),
    currency,
    receipt,
    notes
  });
};

const refundPayment = async (razorpayPaymentId, amountPaise = null) => {
  const options = {};
  if (amountPaise != null) options.amount = amountPaise;
  return instance.payments.refund(razorpayPaymentId, options);
};

const validateWebhookSignature = (rawBodyBuffer, signature) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !Buffer.isBuffer(rawBodyBuffer) || typeof signature !== "string" || !signature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBodyBuffer)
    .digest("hex");

  try {
    const bufferA = Buffer.from(signature, "utf-8");
    const bufferB = Buffer.from(expected, "utf-8");

    if (bufferA.length !== bufferB.length) return false;
    return crypto.timingSafeEqual(bufferA, bufferB);
  } catch (err) {
    logger.error(`Webhook signature validation failed: ${err.message}`);
    return false;
  }
};

export { 
    instance,
    createOrder, 
    refundPayment, 
    validateWebhookSignature };

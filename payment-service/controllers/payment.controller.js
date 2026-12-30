import crypto from "crypto";
import Payment from "../models/Payment.model.js"
import { createOrder as rpCreateOrder, validateWebhookSignature, refundPayment as rpRefund } from "../utils/razorpay.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import notifyOrderService, { fetchOrderFromOrderService } from "../utils/orderService.js";
import logger from "../utils/logger.js";

const minimizeWebhookPayload = (event) => {
  const entity = event?.payload?.payment?.entity;
  return {
    event: event?.event,
    paymentId: entity?.id,
    razorpayOrderId: entity?.order_id,
    status: entity?.status,
    method: entity?.method,
    amount: entity?.amount,
    currency: entity?.currency
  };
};

const createRazorpayOrder = asyncHandler(async (req, res) => {
  const { orderId, currency = "INR", idempotencyKey } = req.body;
  const userId = req.user.id;

  if (!orderId) {
    throw new ApiError(400, "orderId is required");
  }

  if (idempotencyKey) {
    const existing = await Payment.findOne({ idempotencyKey, user: userId });
    if (existing) {
      return res.status(200).json(new ApiResponse(200, existing, "Existing payment"));
    }
  }

  let authoritativeOrder;
  try {
    authoritativeOrder = await fetchOrderFromOrderService(orderId, req.headers.authorization);
  } catch (err) {
    const status = err.response?.status;
    if (status === 404) throw new ApiError(404, "Order not found");
    if (status === 403) throw new ApiError(403, "Not authorized to pay for this order");
    throw new ApiError(502, "Unable to verify order amount with order-service");
  }

  const orderOwnerId = authoritativeOrder?.user?.toString();
  if (orderOwnerId && orderOwnerId !== userId.toString() && req.user.role !== "admin") {
    throw new ApiError(403, "Not authorized to pay for this order");
  }

  const amount = Number(authoritativeOrder?.totalAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(400, "Order total amount must be a positive number");
  }

  const receipt = orderId;
  const order = await rpCreateOrder({ amount, currency, receipt, notes: { orderId, userId } });

  const payment = await Payment.create({
    orderId,
    razorpayOrderId: order.id,
    amount,
    currency,
    status: "created",
    user: userId,
    idempotencyKey: idempotencyKey || undefined
  });

  return res
    .status(201)
    .json(new ApiResponse(201, { order, payment }, "Order created successfully"));
});

const verifyPayment = asyncHandler(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    throw new ApiError(400, "All fields are required");
  }

  if (!process.env.RAZORPAY_KEY_SECRET) {
    throw new ApiError(500, "Payment verification is misconfigured");
  }

  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(body).digest("hex");

  const a = Buffer.from(String(razorpaySignature), "utf-8");
  const b = Buffer.from(expected, "utf-8");
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!valid) {
    throw new ApiError(400, "Invalid signature");
  }

  const existing = await Payment.findOne({ razorpayOrderId });
  if (!existing) {
    throw new ApiError(404, "Payment record not found");
  }

  const isOwner = existing.user && existing.user.toString() === req.user.id.toString();
  if (!isOwner && req.user.role !== "admin") {
    throw new ApiError(403, "Not authorized to verify this payment");
  }

  if (existing.status === "refunded") {
    throw new ApiError(409, "Cannot verify a refunded payment");
  }

  if (existing.status === "paid" && existing.razorpayPaymentId === razorpayPaymentId) {
    return res.status(200).json(new ApiResponse(200, existing, "Payment already verified"));
  }

  existing.razorpayPaymentId = razorpayPaymentId;
  existing.razorpaySignature = razorpaySignature;
  existing.status = "paid";
  await existing.save();

  await notifyOrderService(existing.orderId, "paid", razorpayPaymentId);
  logger.info(`Payment verified for order ${existing.orderId}`);

  return res.status(200).json(new ApiResponse(200, existing, "Payment verified"));
});

const webhookHandler = asyncHandler(async (req, res) => {
  const signature = req.headers["x-razorpay-signature"];
  const rawBody = req.body;

  if (!validateWebhookSignature(rawBody, signature)) {
    logger.warn("Invalid webhook signature");
    return res.status(400).json({ success: false, message: "Invalid signature" });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString("utf-8"));
  } catch {
    return res.status(400).json({ success: false, message: "Invalid JSON payload" });
  }

  const { event: eventName, payload } = event;

  if (eventName === "payment.captured" || eventName === "payment.failed") {
    const entity = payload?.payment?.entity;
    if (!entity?.id || !entity?.order_id) {
      return res.status(400).json({ success: false, message: "Invalid webhook entity" });
    }

    const orderIdFromNotes = entity.notes?.orderId;
    const nextStatus = eventName === "payment.captured" ? "paid" : "failed";

    let payment = await Payment.findOne({ razorpayPaymentId: entity.id });
    if (!payment) payment = await Payment.findOne({ razorpayOrderId: entity.order_id });

    if (!payment) {
      payment = await Payment.create({
        orderId: orderIdFromNotes || entity.order_id,
        razorpayOrderId: entity.order_id,
        razorpayPaymentId: entity.id,
        amount: (entity.amount ?? 0) / 100,
        currency: entity.currency,
        status: nextStatus,
        user: entity.notes?.userId,
        raw: minimizeWebhookPayload(event)
      });
      await notifyOrderService(payment.orderId, nextStatus);
    } else {
      // Prevent late/out-of-order webhooks from downgrading terminal states
      const isDowngrade =
        payment.status === "refunded" ||
        (payment.status === "paid" && nextStatus === "failed");

      if (!isDowngrade) {
        payment.status = nextStatus;
        payment.raw = minimizeWebhookPayload(event);
        payment.razorpayPaymentId = entity.id;
        await payment.save();
        await notifyOrderService(payment.orderId, nextStatus);
      } else {
        logger.warn(`Ignored out-of-order webhook ${eventName} for payment ${payment._id} in status ${payment.status}`);
      }
    }
  }

  return res.status(200).json({ success: true });
});

const refundPayment = asyncHandler(async (req, res) => {
  const { razorpayPaymentId, amount } = req.body;

  if (!razorpayPaymentId) {
    throw new ApiError(400, "razorpayPaymentId required");
  }

  const payment = await Payment.findOne({ razorpayPaymentId });
  if (!payment) {
    throw new ApiError(404, "Payment not found");
  }

  if (payment.status !== "paid") {
    throw new ApiError(400, `Cannot refund payment in status "${payment.status}"`);
  }

  const alreadyRefunded = (payment.refund || [])
    .filter((r) => r.status !== "failed")
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const maxRefundable = payment.amount - alreadyRefunded;

  let amountPaise = null;
  if (amount != null) {
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      throw new ApiError(400, "Refund amount must be a positive number");
    }
    if (parsedAmount > maxRefundable) {
      throw new ApiError(400, `Refund amount exceeds remaining refundable balance (${maxRefundable})`);
    }
    amountPaise = Math.round(parsedAmount * 100);
  }

  const refund = await rpRefund(razorpayPaymentId, amountPaise);

  payment.refund = payment.refund || [];
  const refundAmountPaise = refund?.amount ?? amountPaise;
  payment.refund.push({
    refundId: refund?.id,
    amount: refundAmountPaise != null ? refundAmountPaise / 100 : undefined,
    status: refund?.status || "created"
  });

  const refundCompleted = refund && (refund.status === "processed" || refund.status === "completed");
  if (refundCompleted) {
    payment.status = "refunded";
  }

  await payment.save();
  if (refundCompleted) {
    await notifyOrderService(payment.orderId, "refunded");
  }

  return res.status(200).json(new ApiResponse(200, refund, "Refund initiated"));
});

const getUserPayments = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const payments = await Payment.find({ user: userId }).sort({ createdAt: -1 });
  return res.status(200).json(new ApiResponse(200, payments, "User payments"));
});

const getAllPayments = asyncHandler(async (req, res) => {
  const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const payments = await Payment.find()
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum);
  return res.status(200).json(new ApiResponse(200, payments, "All payments"));
});

export { 
    createRazorpayOrder, 
    verifyPayment, 
    webhookHandler, 
    refundPayment, 
    getUserPayments, 
    getAllPayments };

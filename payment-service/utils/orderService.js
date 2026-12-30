import axios from "axios";
import PendingTask from "../models/PendingTask.model.js";
import logger from "./logger.js";

const getOrderBaseUrl = () => process.env.ORDER_SERVICE_BASE_URL?.replace(/\/$/, "");

const getInternalHeaders = () => {
  const secret = process.env.INTERNAL_SERVICE_SECRET;
  return secret ? { "x-internal-api-key": secret } : {};
};

const fetchOrderFromOrderService = async (orderId, authHeader) => {
  const orderBase = getOrderBaseUrl();
  if (!orderBase) {
    throw new Error("ORDER_SERVICE_BASE_URL is not configured");
  }

  const headers = authHeader ? { Authorization: authHeader } : getInternalHeaders();
  const res = await axios.get(`${orderBase}/${orderId}`, {
    headers,
    timeout: 5000
  });
  return res.data?.data ?? res.data;
};

const notifyOrderService = async (orderId, status, paymentId) => {
  const orderBase = getOrderBaseUrl();
  const payload = paymentId ? { status, paymentId } : { status };

  try {
    if (!orderBase) {
      throw new Error("ORDER_SERVICE_BASE_URL is not configured");
    }

    await axios.patch(`${orderBase}/${orderId}/status`, payload, {
      headers: getInternalHeaders(),
      timeout: 5000
    });
    logger.info(`Order-service notified: ${orderId} -> ${status}`);
  } catch (err) {
    logger.error(`Order-service notify failed for ${orderId}: ${err.message}`);
    try {
      await PendingTask.create({
        type: "ORDER_UPDATE",
        payload: { orderId, ...payload },
        lastError: err.message
      });
    } catch (dbErr) {
      logger.error(`Failed to record pending task for ${orderId}: ${dbErr.message}`);
    }
  }
};

export { fetchOrderFromOrderService };
export default notifyOrderService;

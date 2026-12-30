import crypto from "crypto";
import JWT from "jsonwebtoken";
import { ApiError } from "../utils/ApiError.js";

const authmiddleware = (req,res,next)  => {
    const authHeader = req.headers.authorization;

    if(!authHeader || !authHeader.startsWith("Bearer ")){
        throw new ApiError(401, 'Unauthorized')
    }

    const token = authHeader.split(" ")[1];
    try {
        const decodeToken = JWT.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] })
        req.user = decodeToken
        next();
    } catch (error) {
        throw new ApiError(401, 'Invalid token')
    }
}

const authorizeInternalOrAdmin = (req, res, next) => {
    const internalKey = req.headers["x-internal-api-key"];
    const expectedKey = process.env.INTERNAL_SERVICE_SECRET;

    if (typeof internalKey === "string" && expectedKey) {
        const a = Buffer.from(internalKey, "utf-8");
        const b = Buffer.from(expectedKey, "utf-8");
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
            req.isInternalService = true;
            return next();
        }
    }

    authmiddleware(req, res, () => {
        if (!req.user || req.user.role !== "admin") {
            return next(new ApiError(403, "Forbidden: Requires internal key or admin role"));
        }
        next();
    });
};

export { authorizeInternalOrAdmin };
export default authmiddleware;
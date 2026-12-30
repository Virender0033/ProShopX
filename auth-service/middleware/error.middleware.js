const errorMiddleware = (err, req, res, next) =>{
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal Server Error';

    if (err.code === 11000) {
        statusCode = 409;
        message = 'Duplicate field value entered';
    } else if (err.name === 'CastError') {
        statusCode = 400;
        message = 'Invalid resource identifier';
    }

    res.status(statusCode).json({
        success: false,
        message,
        errors: err.errors || [],
        stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
};

export default errorMiddleware;
import { ZodError, flattenError } from "zod";
import AppError from "../utils/appError.js";

const validate = (schema) => (req, res, next) => {
  try {
    const parsed = schema.parse(req.body);
    req.body = parsed;

    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const messages = err.issues.map((issue) => issue.message);
      const uniqueMessages = [...new Set(messages)];

      const appErr = new AppError(uniqueMessages.join(". "), 400);

      appErr.fieldErrors = flattenError(err).fieldErrors;

      return next(appErr);
    }

    next(err);
  }
};

export default validate;

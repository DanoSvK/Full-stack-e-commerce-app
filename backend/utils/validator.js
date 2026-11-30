import { ZodError, flattenError } from "zod";
import AppError from "../utils/appError.js";

const validate = (schema) => (req, res, next) => {
  try {
    const parsed = schema.parse(req.body);
    req.body = parsed;

    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const appErr = new AppError(
        [...new Set(err.issues.map((issue) => issue.message))].join(". "),
        400,
      );

      appErr.fieldErrors = flattenError(err).fieldErrors;

      return next(appErr);
    }

    next(err);
  }
};

export default validate;

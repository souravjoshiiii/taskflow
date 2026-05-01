let Joi = null;
try {
  Joi = require('joi');
} catch (error) {
  Joi = null;
}

const fallbackValidate = (schema, body) => {
  const value = {};
  const errors = [];
  Object.entries(schema).forEach(([key, rule]) => {
    const raw = body[key];
    if ((raw === undefined || raw === null || raw === '') && rule.required) {
      errors.push(`${key} is required`);
      return;
    }
    if (raw === undefined) return;
    value[key] = typeof raw === 'string' && rule.trim !== false ? raw.trim() : raw;
    if (rule.max && String(value[key]).length > rule.max) errors.push(`${key} is too long`);
    if (rule.min && String(value[key]).length < rule.min) errors.push(`${key} is too short`);
    if (rule.valid && !rule.valid.includes(value[key])) errors.push(`${key} is invalid`);
  });
  return { value, error: errors.length ? { details: errors.map((message) => ({ message })) } : null };
};

const validateBody = (schema) => (req, res, next) => {
  const result = schema?.validate
    ? schema.validate(req.body, { abortEarly: false, stripUnknown: true })
    : fallbackValidate(schema, req.body);
  if (result.error) {
    return res.status(400).json({ errors: result.error.details.map((detail) => detail.message) });
  }
  req.body = result.value;
  next();
};

module.exports = { Joi, validateBody };

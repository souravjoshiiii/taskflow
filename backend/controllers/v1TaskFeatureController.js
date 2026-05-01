const taskFeatures = require('../services/taskFeatureService');

const createComment = async (req, res, next) => {
  try {
    const comment = await taskFeatures.addComment({
      taskId: req.body.taskId,
      parentCommentId: req.body.parentCommentId,
      userId: req.user.id,
      body: req.body.body
    });
    if (!comment) return res.status(404).json({ error: 'Task not found' });
    res.status(201).json({ comment });
  } catch (error) {
    next(error);
  }
};

const listComments = async (req, res, next) => {
  try {
    const comments = await taskFeatures.listComments({
      taskId: req.params.taskId,
      limit: req.pagination.limit,
      offset: req.pagination.offset
    });
    res.json({ comments, page: req.pagination.page, limit: req.pagination.limit });
  } catch (error) {
    next(error);
  }
};

const createAttachment = async (req, res, next) => {
  try {
    const attachment = await taskFeatures.createAttachment({
      taskId: req.body.taskId,
      uploadedBy: req.user.id,
      fileName: req.body.fileName,
      mimeType: req.body.mimeType,
      sizeBytes: req.body.sizeBytes,
      storageKey: req.body.storageKey,
      publicUrl: req.body.publicUrl
    });
    res.status(201).json({ attachment });
  } catch (error) {
    next(error);
  }
};

const upsertLabel = async (req, res, next) => {
  try {
    const label = await taskFeatures.upsertLabel(req.body);
    res.status(201).json({ label });
  } catch (error) {
    next(error);
  }
};

const taskHistory = async (req, res, next) => {
  try {
    const history = await taskFeatures.history({
      taskId: req.params.taskId,
      limit: req.pagination.limit,
      offset: req.pagination.offset
    });
    res.json({ history, page: req.pagination.page, limit: req.pagination.limit });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createAttachment,
  createComment,
  listComments,
  taskHistory,
  upsertLabel
};

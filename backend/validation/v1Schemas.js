const { Joi } = require('../middleware/joiValidate');

const fallback = {
  projectArchive: {},
  comment: {
    taskId: { required: true },
    body: { required: true, min: 1, max: 3000 },
    parentCommentId: {}
  },
  attachment: {
    taskId: { required: true },
    fileName: { required: true, min: 1, max: 255 },
    mimeType: { max: 120 },
    sizeBytes: {},
    storageKey: { required: true, min: 1 },
    publicUrl: {}
  },
  label: {
    projectId: { required: true },
    name: { required: true, min: 1, max: 80 },
    color: { max: 24 }
  },
  emailVerification: { token: { required: true, min: 32 } },
  twoFactorVerify: { code: { required: true, min: 6, max: 8 } },
  oauthGoogle: { idToken: { required: true, min: 10 } },
  oauthGithub: { profile: { required: true } }
  ,
  checklist: { title: { required: true, min: 1, max: 200 } },
  checklistUpdate: { title: { max: 200 }, completed: {} },
  checklistReorder: { orderedIds: { required: true } },
  dependency: { toTaskId: { required: true }, type: { max: 20 } },
  timeStop: { note: { max: 500 } },
  timeManual: { durationMinutes: { required: true }, note: { max: 500 } },
  bulkTasks: { taskIds: { required: true }, action: { required: true }, value: {} },
  milestone: { title: { required: true, min: 1, max: 160 }, dueDate: {}, status: { max: 30 } },
  notificationPreference: { eventType: { required: true, min: 1, max: 80 }, inApp: {}, email: {} }
};

module.exports = Joi
  ? {
      projectArchive: Joi.object({}),
      comment: Joi.object({
        taskId: Joi.string().required(),
        body: Joi.string().trim().min(1).max(3000).required(),
        parentCommentId: Joi.string().allow(null, '')
      }),
      attachment: Joi.object({
        taskId: Joi.string().required(),
        fileName: Joi.string().trim().min(1).max(255).required(),
        mimeType: Joi.string().trim().max(120).allow('', null),
        sizeBytes: Joi.number().integer().min(0).allow(null),
        storageKey: Joi.string().trim().min(1).required(),
        publicUrl: Joi.string().uri().allow('', null)
      }),
      label: Joi.object({
        projectId: Joi.string().required(),
        name: Joi.string().trim().min(1).max(80).required(),
        color: Joi.string().trim().max(24).default('#2457d6')
      }),
      emailVerification: Joi.object({ token: Joi.string().min(32).required() }),
      twoFactorVerify: Joi.object({ code: Joi.string().min(6).max(8).required() }),
      oauthGoogle: Joi.object({ idToken: Joi.string().min(10).required() }),
      oauthGithub: Joi.object({
        profile: Joi.object({
          id: Joi.string().required(),
          email: Joi.string().email().required(),
          name: Joi.string().allow('', null),
          username: Joi.string().allow('', null)
        }).required()
      })
      ,
      checklist: Joi.object({
        title: Joi.string().trim().min(1).max(200).required()
      }),
      checklistUpdate: Joi.object({
        title: Joi.string().trim().max(200),
        completed: Joi.boolean()
      }).min(1),
      checklistReorder: Joi.object({
        orderedIds: Joi.array().items(Joi.string().required()).min(1).required()
      }),
      dependency: Joi.object({
        toTaskId: Joi.string().required(),
        type: Joi.string().valid('blocks', 'blocked_by').default('blocks')
      }),
      timeStop: Joi.object({
        note: Joi.string().trim().max(500).allow('', null)
      }),
      timeManual: Joi.object({
        durationMinutes: Joi.number().integer().min(1).max(24 * 60).required(),
        note: Joi.string().trim().max(500).allow('', null)
      }),
      bulkTasks: Joi.object({
        taskIds: Joi.array().items(Joi.string().required()).min(1).max(200).required(),
        action: Joi.string().valid('updateStatus', 'updateAssignee', 'updatePriority', 'delete').required(),
        value: Joi.any()
      }),
      milestone: Joi.object({
        title: Joi.string().trim().min(1).max(160).required(),
        dueDate: Joi.date().iso().allow(null),
        status: Joi.string().trim().max(30).default('open')
      }),
      notificationPreference: Joi.object({
        eventType: Joi.string().trim().min(1).max(80).required(),
        inApp: Joi.boolean().required(),
        email: Joi.boolean().required()
      })
    }
  : fallback;

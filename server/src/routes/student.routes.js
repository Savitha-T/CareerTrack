const express = require('express');
const { getCurrentUser } = require('../controllers/auth.controller');
const {
  getStudentDashboardHandler,
} = require('../controllers/dashboard.controller');
const {
  listStudentAnnouncementsHandler,
} = require('../controllers/announcement.controller');
const {
  listStudentNotificationsHandler,
  markAllStudentNotificationsReadHandler,
  markStudentNotificationReadHandler,
  unreadNotificationCountHandler,
} = require('../controllers/notification.controller');
const {
  applyToInternship,
  applyToJob,
  getStudentApplication,
  listStudentApplications,
} = require('../controllers/application.controller');
const { createOpportunityHandlers } = require('../controllers/opportunity.controller');
const {
  addCertification,
  addEducation,
  addSkill,
  createStudentProfile,
  deleteCertification,
  deleteEducation,
  deleteSkill,
  getProfileCompletion,
  getStudentProfile,
  updateCertification,
  updateEducation,
  updateSkill,
  updateStudentProfile,
} = require('../controllers/student-profile.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/authorize.middleware');
const parseResumeUpload = require('../middleware/resume-upload.middleware');
const {
  deleteMyResume,
  downloadMyResume,
  listMyResumes,
  replaceMyResumeFile,
  retryMyResumeCleanup,
  setMyPrimaryResume,
  updateMyResumeDetails,
  uploadMyResume,
} = require('../controllers/resume.controller');
const {
  getStudentInterviewById,
  listStudentInterviews,
} = require('../controllers/interview.controller');
const { Internship, Job } = require('../models');
const {
  applicationIdParamValidators,
  applicationListValidators,
  createApplicationValidators,
  opportunityIdParamValidators: applicationOpportunityIdParamValidators,
} = require('../validators/application.validators');
const {
  idParamValidators: opportunityIdParamValidators,
  internshipStudentListValidators,
  jobStudentListValidators,
} = require('../validators/opportunity.validators');
const {
  createCertificationValidators,
  createEducationValidators,
  createProfileValidators,
  createSkillValidators,
  idParamValidators,
  updateCertificationValidators,
  updateEducationValidators,
  updateProfileValidators,
  updateSkillValidators,
} = require('../validators/student-profile.validators');
const {
  interviewIdParamValidators,
  interviewListValidators,
} = require('../validators/interview.validators');
const {
  studentAnnouncementListValidators,
} = require('../validators/announcement.validators');
const {
  notificationIdParamValidators,
  notificationListValidators,
} = require('../validators/notification.validators');
const {
  studentDashboardValidators,
} = require('../validators/dashboard.validators');
const {
  createResumeValidators,
  resumeIdParamValidators,
  updateResumeDetailsValidators,
  updateResumeValidators,
} = require('../validators/resume.validators');

const router = express.Router();
const requireStudent = [requireAuth, authorizeRoles('student')];
const jobs = createOpportunityHandlers({
  Model: Job,
  kind: 'job',
  specificFields: ['employmentType', 'experienceLevel'],
});
const internships = createOpportunityHandlers({
  Model: Internship,
  kind: 'internship',
  specificFields: ['durationWeeks', 'internshipType'],
});

router.get('/me', requireAuth, authorizeRoles('student'), getCurrentUser);
router.get(
  '/dashboard',
  requireStudent,
  studentDashboardValidators,
  getStudentDashboardHandler,
);
router.get(
  '/announcements',
  requireStudent,
  studentAnnouncementListValidators,
  listStudentAnnouncementsHandler,
);
router.get(
  '/notifications',
  requireStudent,
  notificationListValidators,
  listStudentNotificationsHandler,
);
router.get(
  '/notifications/unread-count',
  requireStudent,
  unreadNotificationCountHandler,
);
router.patch(
  '/notifications/read-all',
  requireStudent,
  markAllStudentNotificationsReadHandler,
);
router.patch(
  '/notifications/:notificationId/read',
  requireStudent,
  notificationIdParamValidators,
  markStudentNotificationReadHandler,
);
router.get('/profile/completion', requireStudent, getProfileCompletion);
router.get('/profile', requireStudent, getStudentProfile);
router.post('/profile', requireStudent, createProfileValidators, createStudentProfile);
router.patch('/profile', requireStudent, updateProfileValidators, updateStudentProfile);

router.get('/resumes', requireStudent, listMyResumes);
router.post(
  '/resumes',
  requireStudent,
  parseResumeUpload,
  createResumeValidators,
  uploadMyResume,
);
router.patch(
  '/resumes/:resumeId/file',
  requireStudent,
  resumeIdParamValidators,
  parseResumeUpload,
  updateResumeValidators,
  replaceMyResumeFile,
);
router.post(
  '/resumes/:resumeId/primary',
  requireStudent,
  resumeIdParamValidators,
  setMyPrimaryResume,
);
router.patch(
  '/resumes/:resumeId',
  requireStudent,
  resumeIdParamValidators,
  updateResumeDetailsValidators,
  updateMyResumeDetails,
);
router.post(
  '/resumes/:resumeId/cleanup',
  requireStudent,
  resumeIdParamValidators,
  retryMyResumeCleanup,
);
router.get('/resumes/:resumeId/file', requireStudent, resumeIdParamValidators, downloadMyResume);
router.delete('/resumes/:resumeId', requireStudent, resumeIdParamValidators, deleteMyResume);

router.post(
  '/profile/education',
  requireStudent,
  createEducationValidators,
  addEducation,
);
router.patch(
  '/profile/education/:educationId',
  requireStudent,
  idParamValidators('educationId'),
  updateEducationValidators,
  updateEducation,
);
router.delete(
  '/profile/education/:educationId',
  requireStudent,
  idParamValidators('educationId'),
  deleteEducation,
);

router.post('/profile/skills', requireStudent, createSkillValidators, addSkill);
router.patch(
  '/profile/skills/:skillId',
  requireStudent,
  idParamValidators('skillId'),
  updateSkillValidators,
  updateSkill,
);
router.delete(
  '/profile/skills/:skillId',
  requireStudent,
  idParamValidators('skillId'),
  deleteSkill,
);

router.post(
  '/profile/certifications',
  requireStudent,
  createCertificationValidators,
  addCertification,
);
router.patch(
  '/profile/certifications/:certificationId',
  requireStudent,
  idParamValidators('certificationId'),
  updateCertificationValidators,
  updateCertification,
);
router.delete(
  '/profile/certifications/:certificationId',
  requireStudent,
  idParamValidators('certificationId'),
  deleteCertification,
);

router.get('/jobs', requireStudent, jobStudentListValidators, jobs.listPublished);
router.get(
  '/jobs/:opportunityId',
  requireStudent,
  opportunityIdParamValidators('opportunityId'),
  jobs.getPublished,
);
router.get(
  '/internships',
  requireStudent,
  internshipStudentListValidators,
  internships.listPublished,
);
router.get(
  '/internships/:opportunityId',
  requireStudent,
  opportunityIdParamValidators('opportunityId'),
  internships.getPublished,
);

router.post(
  '/jobs/:opportunityId/applications',
  requireStudent,
  applicationOpportunityIdParamValidators(),
  createApplicationValidators,
  applyToJob,
);
router.post(
  '/internships/:opportunityId/applications',
  requireStudent,
  applicationOpportunityIdParamValidators(),
  createApplicationValidators,
  applyToInternship,
);
router.get('/applications', requireStudent, applicationListValidators, listStudentApplications);
router.get(
  '/applications/:applicationId',
  requireStudent,
  applicationIdParamValidators(),
  getStudentApplication,
);
router.get('/interviews', requireStudent, interviewListValidators, listStudentInterviews);
router.get(
  '/interviews/:interviewId',
  requireStudent,
  interviewIdParamValidators,
  getStudentInterviewById,
);

module.exports = router;

const express = require('express');
const { getCurrentUser } = require('../controllers/auth.controller');
const {
  createAnnouncementHandler,
  deleteAnnouncementHandler,
  getAdminAnnouncementHandler,
  listAdminAnnouncementsHandler,
  publishAnnouncementHandler,
  unpublishAnnouncementHandler,
  updateAnnouncementHandler,
} = require('../controllers/announcement.controller');
const {
  getAdminDashboardHandler,
} = require('../controllers/dashboard.controller');
const {
  getAdminStudent,
  listAdminStudents,
  updateAdminStudentStatus,
} = require('../controllers/admin-student.controller');
const { downloadStudentResume } = require('../controllers/resume.controller');
const {
  bulkUpdateAdminApplicationStatuses,
  createAdminApplicationReviewNote,
  getAdminApplication,
  listAdminApplicationReviewNotes,
  listAdminApplications,
  updateAdminApplicationStatus,
} = require('../controllers/application.controller');
const { createOpportunityHandlers } = require('../controllers/opportunity.controller');
const {
  cancelAdminInterview,
  createAdminInterview,
  listAdminInterviewsForApplication,
  recordAdminInterviewResult,
  updateAdminInterviewSchedule,
} = require('../controllers/interview.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/authorize.middleware');
const { Internship, Job } = require('../models');
const {
  adminApplicationListValidators,
  applicationIdParamValidators,
  applicationReviewNotesListValidators,
  bulkApplicationStatusValidators,
  createApplicationReviewNoteValidators,
  updateApplicationStatusValidators,
} = require('../validators/application.validators');
const {
  applicationInterviewParamValidators,
  interviewIdParamValidators,
  interviewListValidators,
  recordInterviewResultValidators,
  scheduleInterviewValidators,
  updateInterviewScheduleValidators,
} = require('../validators/interview.validators');
const {
  idParamValidators,
  internshipAdminListValidators,
  internshipCreateValidators,
  internshipUpdateValidators,
  jobAdminListValidators,
  jobCreateValidators,
  jobUpdateValidators,
} = require('../validators/opportunity.validators');
const {
  announcementIdParamValidators,
  announcementListValidators,
  createAnnouncementValidators,
  updateAnnouncementValidators,
} = require('../validators/announcement.validators');
const {
  adminDashboardValidators,
} = require('../validators/dashboard.validators');
const {
  adminStudentDetailValidators,
  adminStudentListValidators,
  adminStudentStatusValidators,
  studentIdParamValidators,
} = require('../validators/admin-student.validators');
const { resumeIdParamValidators } = require('../validators/resume.validators');

const router = express.Router();
const requireAdmin = [requireAuth, authorizeRoles('admin')];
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

router.get('/me', requireAuth, authorizeRoles('admin'), getCurrentUser);
router.get(
  '/dashboard',
  requireAdmin,
  adminDashboardValidators,
  getAdminDashboardHandler,
);
router.get('/students', requireAdmin, adminStudentListValidators, listAdminStudents);
router.get(
  '/students/:studentId',
  requireAdmin,
  studentIdParamValidators,
  adminStudentDetailValidators,
  getAdminStudent,
);
router.patch(
  '/students/:studentId/status',
  requireAdmin,
  studentIdParamValidators,
  adminStudentStatusValidators,
  updateAdminStudentStatus,
);
router.get(
  '/students/:studentId/resumes/:resumeId/file',
  requireAdmin,
  studentIdParamValidators,
  resumeIdParamValidators,
  downloadStudentResume,
);

router.get(
  '/announcements',
  requireAdmin,
  announcementListValidators,
  listAdminAnnouncementsHandler,
);
router.post(
  '/announcements',
  requireAdmin,
  createAnnouncementValidators,
  createAnnouncementHandler,
);
router.get(
  '/announcements/:announcementId',
  requireAdmin,
  announcementIdParamValidators,
  getAdminAnnouncementHandler,
);
router.patch(
  '/announcements/:announcementId',
  requireAdmin,
  announcementIdParamValidators,
  updateAnnouncementValidators,
  updateAnnouncementHandler,
);
router.post(
  '/announcements/:announcementId/publish',
  requireAdmin,
  announcementIdParamValidators,
  publishAnnouncementHandler,
);
router.post(
  '/announcements/:announcementId/unpublish',
  requireAdmin,
  announcementIdParamValidators,
  unpublishAnnouncementHandler,
);
router.delete(
  '/announcements/:announcementId',
  requireAdmin,
  announcementIdParamValidators,
  deleteAnnouncementHandler,
);

router.get(
  '/applications',
  requireAdmin,
  adminApplicationListValidators,
  listAdminApplications,
);
router.post(
  '/applications/bulk-status',
  requireAdmin,
  bulkApplicationStatusValidators,
  bulkUpdateAdminApplicationStatuses,
);
router.get(
  '/applications/:applicationId',
  requireAdmin,
  applicationIdParamValidators(),
  getAdminApplication,
);
router.get(
  '/applications/:applicationId/review-notes',
  requireAdmin,
  applicationIdParamValidators(),
  applicationReviewNotesListValidators,
  listAdminApplicationReviewNotes,
);
router.post(
  '/applications/:applicationId/review-notes',
  requireAdmin,
  applicationIdParamValidators(),
  createApplicationReviewNoteValidators,
  createAdminApplicationReviewNote,
);
router.patch(
  '/applications/:applicationId/status',
  requireAdmin,
  applicationIdParamValidators(),
  updateApplicationStatusValidators,
  updateAdminApplicationStatus,
);
router.post(
  '/applications/:applicationId/interviews',
  requireAdmin,
  applicationInterviewParamValidators,
  scheduleInterviewValidators,
  createAdminInterview,
);
router.get(
  '/applications/:applicationId/interviews',
  requireAdmin,
  applicationInterviewParamValidators,
  interviewListValidators,
  listAdminInterviewsForApplication,
);
router.patch(
  '/interviews/:interviewId/result',
  requireAdmin,
  interviewIdParamValidators,
  recordInterviewResultValidators,
  recordAdminInterviewResult,
);
router.post(
  '/interviews/:interviewId/cancel',
  requireAdmin,
  interviewIdParamValidators,
  cancelAdminInterview,
);
router.patch(
  '/interviews/:interviewId',
  requireAdmin,
  interviewIdParamValidators,
  updateInterviewScheduleValidators,
  updateAdminInterviewSchedule,
);

router.get('/jobs', requireAdmin, jobAdminListValidators, jobs.listAdmin);
router.post('/jobs', requireAdmin, jobCreateValidators, jobs.create);
router.get(
  '/jobs/:opportunityId',
  requireAdmin,
  idParamValidators('opportunityId'),
  jobs.getAdmin,
);
router.patch(
  '/jobs/:opportunityId',
  requireAdmin,
  idParamValidators('opportunityId'),
  jobUpdateValidators,
  jobs.update,
);
router.delete(
  '/jobs/:opportunityId',
  requireAdmin,
  idParamValidators('opportunityId'),
  jobs.remove,
);
router.post(
  '/jobs/:opportunityId/publish',
  requireAdmin,
  idParamValidators('opportunityId'),
  jobs.publish,
);
router.post(
  '/jobs/:opportunityId/unpublish',
  requireAdmin,
  idParamValidators('opportunityId'),
  jobs.unpublish,
);

router.get(
  '/internships',
  requireAdmin,
  internshipAdminListValidators,
  internships.listAdmin,
);
router.post('/internships', requireAdmin, internshipCreateValidators, internships.create);
router.get(
  '/internships/:opportunityId',
  requireAdmin,
  idParamValidators('opportunityId'),
  internships.getAdmin,
);
router.patch(
  '/internships/:opportunityId',
  requireAdmin,
  idParamValidators('opportunityId'),
  internshipUpdateValidators,
  internships.update,
);
router.delete(
  '/internships/:opportunityId',
  requireAdmin,
  idParamValidators('opportunityId'),
  internships.remove,
);
router.post(
  '/internships/:opportunityId/publish',
  requireAdmin,
  idParamValidators('opportunityId'),
  internships.publish,
);
router.post(
  '/internships/:opportunityId/unpublish',
  requireAdmin,
  idParamValidators('opportunityId'),
  internships.unpublish,
);

module.exports = router;

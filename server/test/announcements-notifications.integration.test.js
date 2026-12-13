const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const path = require('node:path');
const test = require('node:test');
const dotenv = require('dotenv');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const {
  Announcement,
  Application,
  Interview,
  Internship,
  Job,
  Notification,
  NotificationOutbox,
  User,
} = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');
const { deliverOutboxEvent, processOutboxBatch } = require('../src/workers/notification-outbox.worker');

const TEST_SECRET = 'announcement-notification-test-secret';
const envConfig = dotenv.config({
  path: path.resolve(__dirname, '../.env'),
  quiet: true,
});
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error(
    'MONGODB_TEST_URI is missing from server/.env. Configure a dedicated test database URI.',
  );
}

function assertDedicatedTestDatabase(uri) {
  const parsed = new URL(uri);
  if (
    !['mongodb:', 'mongodb+srv:'].includes(parsed.protocol) ||
    parsed.pathname.replace(/\/+$/, '') !== '/careertrack_test'
  ) {
    throw new Error('Announcement/notification tests require careertrack_test.');
  }

  const testTarget = `${parsed.hostname.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`;
  const productionUris = [
    envConfig.parsed?.MONGODB_URI,
    process.env.MONGODB_URI,
  ].filter(Boolean);
  if (productionUris.some((productionUri) => {
    const production = new URL(productionUri);
    return testTarget === `${production.hostname.toLowerCase()}${production.pathname.replace(/\/+$/, '')}`;
  })) {
    throw new Error(
      'MONGODB_TEST_URI must target a database different from MONGODB_URI.',
    );
  }
}

function makeToken(userId, role) {
  return jwt.sign({ role }, TEST_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: '1h',
    subject: userId,
  });
}

async function startTestServer() {
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, '127.0.0.1');
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });
  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

async function request(baseUrl, route, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { response, body: await response.json() };
}

function makeJob({ postedBy, title = 'Notification Test Job' }) {
  return {
    title,
    company: 'Signal Systems',
    description: 'A job used by notification integration tests.',
    employmentType: 'full-time',
    applicationDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    postedBy,
    status: 'draft',
  };
}

function makeInternship({ postedBy }) {
  return {
    title: 'Notification Test Internship',
    company: 'Signal Systems',
    description: 'An internship used by notification integration tests.',
    durationWeeks: 12,
    applicationDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    postedBy,
    status: 'draft',
  };
}

test(
  'announcements and notifications enforce access, expiry, idempotency, and reliable event delivery',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    const createdAnnouncementIds = [];
    const createdApplicationIds = [];
    const createdInterviewIds = [];
    const createdJobIds = [];
    const createdInternshipIds = [];
    const createdEntityIds = [];
    let server;

    t.after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          if (createdUserIds.length > 0) {
            await Notification.deleteMany({
              recipient: { $in: createdUserIds },
            });
          }
          if (createdEntityIds.length > 0) {
            await NotificationOutbox.deleteMany({
              relatedEntityId: { $in: createdEntityIds },
            });
          }
          if (createdInterviewIds.length > 0) {
            await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
          }
          if (createdApplicationIds.length > 0) {
            await Application.deleteMany({ _id: { $in: createdApplicationIds } });
          }
          if (createdJobIds.length > 0) {
            await Job.deleteMany({ _id: { $in: createdJobIds } });
          }
          if (createdInternshipIds.length > 0) {
            await Internship.deleteMany({ _id: { $in: createdInternshipIds } });
          }
          if (createdAnnouncementIds.length > 0) {
            await Announcement.deleteMany({ _id: { $in: createdAnnouncementIds } });
          }
          if (createdUserIds.length > 0) {
            await User.deleteMany({ _id: { $in: createdUserIds } });
          }
        }
      } finally {
        if (server) {
          await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          });
        }
        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
        if (previousJwtSecret === undefined) {
          delete process.env.JWT_SECRET;
        } else {
          process.env.JWT_SECRET = previousJwtSecret;
        }
      }
    });

    assertDedicatedTestDatabase(testUri);
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
    process.env.JWT_SECRET = TEST_SECRET;
    await Promise.all([
      Announcement.init(),
      Application.init(),
      Interview.init(),
      Internship.init(),
      Job.init(),
      Notification.init(),
      NotificationOutbox.init(),
      User.init(),
    ]);

    const password = await hashPassword('test-password-123');
    const [admin, student, secondStudent] = await User.create([
      {
        name: 'Announcement Admin',
        email: `announcement-admin-${Date.now()}@example.test`,
        password,
        role: 'admin',
      },
      {
        name: 'Notification Student',
        email: `notification-student-${Date.now()}@example.test`,
        password,
      },
      {
        name: 'Second Notification Student',
        email: `notification-student-two-${Date.now()}@example.test`,
        password,
      },
    ]);
    createdUserIds.push(admin._id, student._id, secondStudent._id);
    const adminToken = makeToken(admin._id.toString(), 'admin');
    const studentToken = makeToken(student._id.toString(), 'student');
    const secondStudentToken = makeToken(secondStudent._id.toString(), 'student');
    const started = await startTestServer();
    server = started.server;

    const deniedAnnouncements = await request(
      started.baseUrl,
      '/api/admin/announcements',
      { token: studentToken },
    );
    assert.equal(deniedAnnouncements.response.status, 403);
    const adminCannotReadStudentInbox = await request(
      started.baseUrl,
      '/api/student/notifications',
      { token: adminToken },
    );
    assert.equal(adminCannotReadStudentInbox.response.status, 403);

    const createAnnouncement = await request(
      started.baseUrl,
      '/api/admin/announcements',
      {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Career Fair Registration',
          content: 'Registration is open for the career fair.',
          category: 'event',
          targetAudience: 'students',
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        },
      },
    );
    assert.equal(createAnnouncement.response.status, 201);
    const announcement = createAnnouncement.body.data.announcement;
    createdAnnouncementIds.push(announcement._id);
    createdEntityIds.push(new mongoose.Types.ObjectId(announcement._id));
    assert.equal(announcement.status, 'draft');
    assert.equal(Object.hasOwn(announcement, 'createdBy'), false);

    const partialAnnouncementUpdate = await request(
      started.baseUrl,
      `/api/admin/announcements/${announcement._id}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { title: 'Updated Career Fair Registration' },
      },
    );
    assert.equal(partialAnnouncementUpdate.response.status, 200);
    assert.equal(
      partialAnnouncementUpdate.body.data.announcement.content,
      'Registration is open for the career fair.',
    );
    const lifecycleFieldRejected = await request(
      started.baseUrl,
      `/api/admin/announcements/${announcement._id}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'published' },
      },
    );
    assert.equal(lifecycleFieldRejected.response.status, 400);

    const hiddenDrafts = await request(
      started.baseUrl,
      '/api/student/announcements',
      { token: studentToken },
    );
    assert.equal(hiddenDrafts.response.status, 200);
    assert.equal(hiddenDrafts.body.data.announcements.length, 0);

    const publishAnnouncement = await request(
      started.baseUrl,
      `/api/admin/announcements/${announcement._id}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(publishAnnouncement.response.status, 200);
    assert.equal(publishAnnouncement.body.data.announcement.status, 'published');
    const repeatedPublish = await request(
      started.baseUrl,
      `/api/admin/announcements/${announcement._id}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(repeatedPublish.response.status, 409);

    const draftToDelete = await request(
      started.baseUrl,
      '/api/admin/announcements',
      {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Temporary Draft',
          content: 'This draft will be removed.',
        },
      },
    );
    assert.equal(draftToDelete.response.status, 201);
    createdAnnouncementIds.push(draftToDelete.body.data.announcement._id);
    const deleteDraft = await request(
      started.baseUrl,
      `/api/admin/announcements/${draftToDelete.body.data.announcement._id}`,
      { method: 'DELETE', token: adminToken },
    );
    assert.equal(deleteDraft.response.status, 200);

    const expiredAnnouncement = await Announcement.create({
      title: 'Expired Announcement',
      content: 'This announcement has expired.',
      status: 'published',
      publishedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      createdBy: admin._id,
    });
    createdAnnouncementIds.push(expiredAnnouncement._id);
    const expiredAnnouncementId = expiredAnnouncement._id;
    createdEntityIds.push(expiredAnnouncementId);

    const job = await Job.create(makeJob({ postedBy: admin._id }));
    createdJobIds.push(job._id);
    createdEntityIds.push(job._id);
    const internship = await Internship.create(makeInternship({ postedBy: admin._id }));
    createdInternshipIds.push(internship._id);
    createdEntityIds.push(internship._id);

    const publishJob = await request(
      started.baseUrl,
      `/api/admin/jobs/${job._id}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(publishJob.response.status, 200);
    const repeatJobPublish = await request(
      started.baseUrl,
      `/api/admin/jobs/${job._id}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(repeatJobPublish.response.status, 409);
    const publishInternship = await request(
      started.baseUrl,
      `/api/admin/internships/${internship._id}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(publishInternship.response.status, 200);

    const application = await Application.create({
      student: student._id,
      opportunityType: 'job',
      job: job._id,
      status: 'pending',
      statusHistory: [{
        status: 'pending',
        changedBy: student._id,
        changedAt: new Date(),
      }],
    });
    createdApplicationIds.push(application._id);
    createdEntityIds.push(application._id);

    const conflictingEventKey =
      `application:${application._id}:status:${application.statusHistory.length}:under_review`;
    const conflictingEvent = await NotificationOutbox.create({
      eventKey: conflictingEventKey,
      type: 'application_status_changed',
      recipient: student._id,
      title: 'Application status updated',
      message: 'A conflicting event used to verify rollback.',
      relatedEntityType: 'application',
      relatedEntityId: application._id,
    });
    const failedStatusUpdate = await request(
      started.baseUrl,
      `/api/admin/applications/${application._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'under_review' },
      },
    );
    assert.equal(failedStatusUpdate.response.status, 409);
    const unchangedApplication = await Application.findById(application._id);
    assert.equal(unchangedApplication.status, 'pending');
    assert.equal(unchangedApplication.statusHistory.length, 1);
    await NotificationOutbox.deleteOne({ _id: conflictingEvent._id });

    const statusUpdate = await request(
      started.baseUrl,
      `/api/admin/applications/${application._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'under_review' },
      },
    );
    assert.equal(statusUpdate.response.status, 200);
    const repeatedStatus = await request(
      started.baseUrl,
      `/api/admin/applications/${application._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'under_review' },
      },
    );
    assert.equal(repeatedStatus.response.status, 200);
    assert.equal(
      (await NotificationOutbox.countDocuments({
        relatedEntityId: application._id,
        type: 'application_status_changed',
      })),
      1,
    );

    const scheduledAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const scheduleInterview = await request(
      started.baseUrl,
      `/api/admin/applications/${application._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: {
          round: 1,
          type: 'technical',
          scheduledAt: scheduledAt.toISOString(),
          durationMinutes: 45,
          format: 'online',
          meetingUrl: 'https://meet.example.test/phase10',
        },
      },
    );
    assert.equal(scheduleInterview.response.status, 201);
    const interviewId = scheduleInterview.body.data.interview._id;
    createdInterviewIds.push(new mongoose.Types.ObjectId(interviewId));
    createdEntityIds.push(new mongoose.Types.ObjectId(interviewId));

    const rescheduledAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const reschedule = await request(
      started.baseUrl,
      `/api/admin/interviews/${interviewId}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { scheduledAt: rescheduledAt.toISOString() },
      },
    );
    assert.equal(reschedule.response.status, 200);
    const noOpReschedule = await request(
      started.baseUrl,
      `/api/admin/interviews/${interviewId}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { scheduledAt: rescheduledAt.toISOString() },
      },
    );
    assert.equal(noOpReschedule.response.status, 200);
    assert.equal(
      await NotificationOutbox.countDocuments({
        relatedEntityId: interviewId,
        type: 'interview_rescheduled',
      }),
      1,
    );

    const interviewResult = await request(
      started.baseUrl,
      `/api/admin/interviews/${interviewId}/result`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { result: 'passed', score: 91, feedback: 'Clear explanation.' },
      },
    );
    assert.equal(interviewResult.response.status, 200);
    const studentInterviewList = await request(
      started.baseUrl,
      '/api/student/interviews',
      { token: studentToken },
    );
    assert.equal(studentInterviewList.response.status, 200);
    assert.equal(studentInterviewList.body.data.interviews.length, 1);

    const beforeDelivery = await request(
      started.baseUrl,
      '/api/student/announcements',
      { token: studentToken },
    );
    assert.equal(beforeDelivery.body.data.announcements.length, 1);
    assert.equal(
      beforeDelivery.body.data.announcements[0]._id,
      announcement._id,
    );
    assert.equal(
      beforeDelivery.body.data.announcements.some(
        (record) => record._id === expiredAnnouncementId.toString(),
      ),
      false,
    );

    const delivery = await processOutboxBatch({
      batchSize: 50,
      eventFilter: { relatedEntityId: { $in: createdEntityIds } },
      logger: { error() {} },
    });
    assert.ok(delivery.delivered >= 7);
    assert.equal(delivery.retried, 0);

    const studentNotifications = await request(
      started.baseUrl,
      '/api/student/notifications',
      { token: studentToken },
    );
    assert.equal(studentNotifications.response.status, 200);
    const studentItems = studentNotifications.body.data.notifications;
    const studentTypes = studentItems.map((item) => item.type);
    for (const requiredType of [
      'announcement_published',
      'opportunity_published',
      'application_status_changed',
      'interview_scheduled',
      'interview_rescheduled',
      'interview_result',
    ]) {
      assert.ok(studentTypes.includes(requiredType), `Missing ${requiredType}`);
    }
    assert.equal(
      studentItems.some(
        (item) => Object.hasOwn(item, 'eventKey') || Object.hasOwn(item, 'recipient'),
      ),
      false,
    );
    assert.equal(
      studentItems.some((item) => Object.hasOwn(item, 'createdBy')),
      false,
    );
    assert.ok(studentItems.some(
      (item) => item.relatedEntityId === job._id.toString() &&
        item.type === 'opportunity_published',
    ));
    assert.ok(studentItems.some(
      (item) => item.relatedEntityId === internship._id.toString() &&
        item.type === 'opportunity_published',
    ));
    assert.equal(
      await Notification.countDocuments({
        recipient: admin._id,
        relatedEntityId: { $in: createdEntityIds },
      }),
      0,
    );

    const secondStudentNotifications = await request(
      started.baseUrl,
      '/api/student/notifications',
      { token: secondStudentToken },
    );
    assert.equal(
      await Notification.countDocuments({
        recipient: secondStudent._id,
        relatedEntityId: {
          $in: [
            new mongoose.Types.ObjectId(announcement._id),
            job._id,
            internship._id,
          ],
        },
      }),
      3,
    );
    assert.ok(secondStudentNotifications.body.data.notifications.length >= 3);

    const unreadCount = await request(
      started.baseUrl,
      '/api/student/notifications/unread-count',
      { token: studentToken },
    );
    assert.equal(unreadCount.body.data.unreadCount, studentItems.length);

    const otherOwnerRead = await request(
      started.baseUrl,
      `/api/student/notifications/${studentItems[0]._id}/read`,
      { method: 'PATCH', token: secondStudentToken },
    );
    assert.equal(otherOwnerRead.response.status, 404);
    const markRead = await request(
      started.baseUrl,
      `/api/student/notifications/${studentItems[0]._id}/read`,
      { method: 'PATCH', token: studentToken },
    );
    assert.equal(markRead.response.status, 200);
    const repeatMarkRead = await request(
      started.baseUrl,
      `/api/student/notifications/${studentItems[0]._id}/read`,
      { method: 'PATCH', token: studentToken },
    );
    assert.equal(repeatMarkRead.response.status, 200);
    const unreadOnly = await request(
      started.baseUrl,
      '/api/student/notifications?unreadOnly=true&limit=1',
      { token: studentToken },
    );
    assert.equal(unreadOnly.body.data.notifications.length, 1);
    assert.equal(unreadOnly.body.data.pagination.total, studentItems.length - 1);
    const invalidLimit = await request(
      started.baseUrl,
      '/api/student/notifications?limit=51',
      { token: studentToken },
    );
    assert.equal(invalidLimit.response.status, 400);

    const retryEvent = await NotificationOutbox.create({
      eventKey: `integration-retry:${application._id}`,
      type: 'application_status_changed',
      recipient: student._id,
      title: 'Retry-safe event',
      message: 'This event verifies reliable retry.',
      relatedEntityType: 'application',
      relatedEntityId: application._id,
    });
    let failAfterInsert = true;
    const firstAttemptAt = new Date();
    const firstAttempt = await processOutboxBatch({
      batchSize: 1,
      now: firstAttemptAt,
      deliverEvent: async (event) => {
        await deliverOutboxEvent(event);
        if (failAfterInsert) {
          failAfterInsert = false;
          throw new Error('simulated post-insert delivery interruption');
        }
      },
      eventFilter: { relatedEntityId: { $in: createdEntityIds } },
      logger: { error() {} },
    });
    assert.deepEqual(firstAttempt, { delivered: 0, retried: 1 });
    const pendingRetry = await NotificationOutbox.findById(retryEvent._id);
    assert.equal(pendingRetry.status, 'pending');
    assert.equal(pendingRetry.attempts, 1);
    const retryNotificationCount = await Notification.countDocuments({
      recipient: student._id,
      eventKey: retryEvent.eventKey,
    });
    assert.equal(retryNotificationCount, 1);

    const secondAttempt = await processOutboxBatch({
      batchSize: 1,
      now: new Date(firstAttemptAt.getTime() + 2 * 1000),
      eventFilter: { relatedEntityId: { $in: createdEntityIds } },
      logger: { error() {} },
    });
    assert.deepEqual(secondAttempt, { delivered: 1, retried: 0 });
    assert.equal(
      await Notification.countDocuments({
        recipient: student._id,
        eventKey: retryEvent.eventKey,
      }),
      1,
    );

    const markAll = await request(
      started.baseUrl,
      '/api/student/notifications/read-all',
      { method: 'PATCH', token: studentToken },
    );
    assert.equal(markAll.response.status, 200);
    assert.ok(markAll.body.data.modifiedCount >= studentItems.length - 1);
    const finalUnreadCount = await request(
      started.baseUrl,
      '/api/student/notifications/unread-count',
      { token: studentToken },
    );
    assert.equal(finalUnreadCount.body.data.unreadCount, 0);
    assert.equal(
      await Notification.countDocuments({
        recipient: secondStudent._id,
        readAt: null,
        relatedEntityId: {
          $in: [
            new mongoose.Types.ObjectId(announcement._id),
            job._id,
            internship._id,
          ],
        },
      }),
      3,
    );

    const unpublish = await request(
      started.baseUrl,
      `/api/admin/announcements/${announcement._id}/unpublish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(unpublish.response.status, 200);
    const afterUnpublish = await request(
      started.baseUrl,
      '/api/student/announcements',
      { token: studentToken },
    );
    assert.equal(afterUnpublish.body.data.announcements.length, 0);
  },
);

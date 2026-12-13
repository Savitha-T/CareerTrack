const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const test = require('node:test');
const models = require('../src/models');

const objectId = () => new mongoose.Types.ObjectId();

test('model registry exports all domain models', () => {
  assert.deepEqual(Object.keys(models).sort(), [
    'Announcement',
    'Application',
    'ApplicationReviewNote',
    'Certification',
    'Internship',
    'Interview',
    'Job',
    'Notification',
    'NotificationOutbox',
    'Resume',
    'Skill',
    'StudentProfile',
    'User',
  ]);
});

test('all models accept valid documents without a database connection', async () => {
  const userId = objectId();
  const profileId = objectId();
  const adminId = objectId();
  const applicationId = objectId();
  const opportunityId = objectId();
  const validDocuments = [
    new models.User({
      name: 'Avery Student',
      email: 'AVERY@example.com',
      password: 'hashed-password-placeholder',
    }),
    new models.StudentProfile({ user: userId }),
    new models.Skill({
      studentProfile: profileId,
      name: 'JavaScript',
      category: 'technical',
    }),
    new models.Certification({
      studentProfile: profileId,
      name: 'Cloud Fundamentals',
      issuer: 'Example Academy',
      issueDate: new Date('2025-01-01'),
    }),
    new models.Resume({
      studentProfile: profileId,
      title: 'Current resume',
      fileName: 'resume.pdf',
      fileUrl: 'https://files.example.test/resume.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1024,
    }),
    new models.Job({
      title: 'Software Engineer',
      company: 'Example Company',
      description: 'Build and maintain software.',
      employmentType: 'full-time',
      applicationDeadline: new Date('2030-01-01'),
      postedBy: adminId,
    }),
    new models.Internship({
      title: 'Engineering Intern',
      company: 'Example Company',
      description: 'Learn by contributing to engineering projects.',
      durationWeeks: 12,
      applicationDeadline: new Date('2030-01-01'),
      postedBy: adminId,
    }),
    new models.Application({
      student: userId,
      opportunityType: 'job',
      job: opportunityId,
    }),
    new models.ApplicationReviewNote({
      application: applicationId,
      author: adminId,
      note: 'Review note.',
    }),
    new models.Interview({
      application: applicationId,
      round: 1,
      scheduledAt: new Date('2030-01-01T10:00:00Z'),
      format: 'online',
      meetingUrl: 'https://meet.example.test/phase9',
      scheduledBy: adminId,
    }),
    new models.Announcement({
      title: 'Placement event',
      content: 'Registration is now open.',
      createdBy: adminId,
    }),
    new models.Notification({
      recipient: userId,
      eventKey: 'application:sample:status:1:under_review',
      type: 'application_status_changed',
      title: 'Application status updated',
      message: 'Your application status changed to under review.',
      relatedEntityType: 'application',
      relatedEntityId: applicationId,
    }),
    new models.NotificationOutbox({
      eventKey: 'job:sample:published:1',
      type: 'opportunity_published',
      audience: 'students',
      title: 'New job opportunity',
      message: 'Example Company published a new job opportunity.',
      relatedEntityType: 'job',
      relatedEntityId: opportunityId,
    }),
  ];

  for (const document of validDocuments) {
    await document.validate();
  }
});

test('user email is normalized and password is excluded from query results', async () => {
  const user = new models.User({
    name: 'Avery Student',
    email: 'AVERY@EXAMPLE.COM',
    password: 'hashed-password-placeholder',
  });

  await user.validate();

  assert.equal(user.email, 'avery@example.com');
  assert.equal(user.nameSearch, 'avery student');
  assert.equal(models.User.schema.path('password').options.select, false);
  assert.equal(user.role, 'student');
  assert.ok(models.User.schema.indexes().some(([fields]) => (
    fields.role === 1 &&
    fields.isActive === 1 &&
    fields.createdAt === 1 &&
    fields._id === 1
  )));
});

test('student profile declares one unique index for its user reference', () => {
  const userIndexes = models.StudentProfile.schema
    .indexes()
    .filter(([fields]) => fields.user === 1 && Object.keys(fields).length === 1);

  assert.equal(userIndexes.length, 1);
  assert.equal(userIndexes[0][1].unique, true);
});

test('application opportunity type must match its referenced opportunity', async () => {
  const invalidApplication = new models.Application({
    student: objectId(),
    opportunityType: 'job',
    internship: objectId(),
  });

  await assert.rejects(invalidApplication.validate(), (error) => {
    assert.ok(error.errors.job);
    assert.ok(error.errors.internship);
    return true;
  });
});

test('certification expiry cannot precede its issue date', async () => {
  const certification = new models.Certification({
    studentProfile: objectId(),
    name: 'Cloud Fundamentals',
    issuer: 'Example Academy',
    issueDate: new Date('2025-05-01'),
    expiryDate: new Date('2025-04-30'),
  });

  await assert.rejects(certification.validate(), (error) => {
    assert.ok(error.errors.expiryDate);
    return true;
  });
});

test('applications have separate unique indexes for job and internship duplicates', () => {
  const indexes = models.Application.schema.indexes();
  const studentJobIndex = indexes.find(
    ([fields]) => fields.student === 1 && fields.job === 1,
  );
  const studentInternshipIndex = indexes.find(
    ([fields]) => fields.student === 1 && fields.internship === 1,
  );

  assert.equal(studentJobIndex[1].unique, true);
  assert.equal(studentInternshipIndex[1].unique, true);
});

test('notification outbox has a stable recent-activity index', () => {
  const recentActivityIndex = models.NotificationOutbox.schema.indexes().find(
    ([fields]) => (
      fields.createdAt === -1 &&
      fields._id === -1 &&
      Object.keys(fields).length === 2
    ),
  );

  assert.ok(recentActivityIndex);
});

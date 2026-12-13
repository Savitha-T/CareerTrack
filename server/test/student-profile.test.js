const assert = require('node:assert/strict');
const test = require('node:test');
const { calculateProfileCompletion } = require('../src/services/student-profile.service');

test('profile completion is zero when no profile data is present', () => {
  const completion = calculateProfileCompletion(null);

  assert.equal(completion.percentage, 0);
  assert.equal(
    completion.breakdown.reduce((total, item) => total + item.weight, 0),
    100,
  );
  assert.ok(completion.breakdown.every((item) => item.complete === false));
});

test('profile completion awards only completed checklist items', () => {
  const completion = calculateProfileCompletion(
    {
      headline: 'Software engineering student',
      bio: 'Interested in accessible software.',
      phone: '',
      location: 'Toronto',
      education: [{ institution: 'Example University' }],
      linkedinUrl: '',
      githubUrl: 'https://github.com/example',
    },
    [{ category: 'technical' }],
    [],
  );

  assert.equal(completion.percentage, 75);
  assert.deepEqual(
    completion.breakdown
      .filter((item) => item.complete)
      .map((item) => item.key),
    ['headline', 'bio', 'location', 'education', 'technicalSkills', 'professionalLink'],
  );
});

test('profile completion reaches 100 when every weighted criterion is satisfied', () => {
  const completion = calculateProfileCompletion(
    {
      headline: 'Software engineering student',
      bio: 'Interested in accessible software.',
      phone: '+1 555 0100',
      location: 'Toronto',
      education: [{ institution: 'Example University' }],
      portfolioUrl: 'https://portfolio.example.test',
    },
    [{ category: 'technical' }, { category: 'soft' }],
    [{ name: 'Cloud Fundamentals' }],
  );

  assert.equal(completion.percentage, 100);
  assert.ok(completion.breakdown.every((item) => item.earned === item.weight));
});

test('profile completion is dynamically recalculated from skills and certifications', () => {
  const profile = { headline: 'Student' };
  const withSkill = calculateProfileCompletion(profile, [{ category: 'technical' }]);
  const withCertificate = calculateProfileCompletion(
    profile,
    [{ category: 'technical' }],
    [{ name: 'Cloud Fundamentals' }],
  );

  assert.equal(withSkill.percentage, 25);
  assert.equal(withCertificate.percentage, 35);
});

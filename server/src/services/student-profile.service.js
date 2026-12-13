const PROFILE_COMPLETION_ITEMS = [
  {
    key: 'headline',
    label: 'Profile headline',
    weight: 10,
    isComplete: (profile) => hasText(profile?.headline),
  },
  {
    key: 'bio',
    label: 'Profile summary',
    weight: 10,
    isComplete: (profile) => hasText(profile?.bio),
  },
  {
    key: 'phone',
    label: 'Phone number',
    weight: 10,
    isComplete: (profile) => hasText(profile?.phone),
  },
  {
    key: 'location',
    label: 'Location',
    weight: 10,
    isComplete: (profile) => hasText(profile?.location),
  },
  {
    key: 'education',
    label: 'Education history',
    weight: 20,
    isComplete: (profile) => profile?.education?.length > 0,
  },
  {
    key: 'technicalSkills',
    label: 'Technical skills',
    weight: 15,
    isComplete: (_profile, skills) =>
      skills.some((skill) => skill.category === 'technical'),
  },
  {
    key: 'softSkills',
    label: 'Soft skills',
    weight: 5,
    isComplete: (_profile, skills) =>
      skills.some((skill) => skill.category === 'soft'),
  },
  {
    key: 'certifications',
    label: 'Certifications',
    weight: 10,
    isComplete: (_profile, _skills, certifications) => certifications.length > 0,
  },
  {
    key: 'professionalLink',
    label: 'Professional profile link',
    weight: 10,
    isComplete: (profile) =>
      [profile?.linkedinUrl, profile?.githubUrl, profile?.portfolioUrl].some(hasText),
  },
];

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function calculateProfileCompletion(profile, skills = [], certifications = []) {
  const breakdown = PROFILE_COMPLETION_ITEMS.map((item) => {
    const complete = item.isComplete(profile, skills, certifications);

    return {
      key: item.key,
      label: item.label,
      weight: item.weight,
      complete,
      earned: complete ? item.weight : 0,
    };
  });

  return {
    percentage: breakdown.reduce((total, item) => total + item.earned, 0),
    breakdown,
  };
}

module.exports = { calculateProfileCompletion };

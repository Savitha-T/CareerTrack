import PageHeader from '../components/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';

export default function WorkspacePlaceholderPage({ role }) {
  const { user } = useAuth();
  const isAdmin = role === 'admin';
  const title = isAdmin ? 'Placement workspace' : 'Student workspace';

  return (
    <section className="workspace-placeholder-content">
      <PageHeader
        eyebrow={isAdmin ? 'ADMIN ACCESS VERIFIED' : 'STUDENT ACCESS VERIFIED'}
        title={title}
        description={`You’re signed in, ${user?.name}. Authentication and role protection are ready. Workspace features will be connected in a later step.`}
      />
      <div className="placeholder-card">
        <span className="placeholder-card-mark" aria-hidden="true">
          {isAdmin ? 'A' : 'S'}
        </span>
        <h2>Your workspace is ready</h2>
        <p>
          Shared navigation and account controls are in place. The role-specific
          tools will be added in upcoming steps.
        </p>
      </div>
    </section>
  );
}

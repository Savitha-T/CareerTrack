import {
  ArrowRight,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const featureItems = [
  'Build a profile that reflects your strengths',
  'Explore relevant jobs and internships',
  'Keep applications and interviews organized',
];

function FeatureList() {
  return (
    <ul className="feature-list">
      {featureItems.map((item) => (
        <li key={item}>
          <span className="feature-check" aria-hidden="true">✓</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function LandingPage() {
  return (
    <main className="landing-page">
      <header className="topbar">
        <Link className="brand" to="/" aria-label="CareerTrack home">
          <span className="brand-mark">
            <GraduationCap size={24} strokeWidth={2.2} />
          </span>
          <span className="brand-name">CareerTrack</span>
        </Link>

        <div className="topbar-label">STUDENT CAREER &amp; PLACEMENT HUB</div>

        <Link className="topbar-link" to="/student/login">
          Student sign in
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-star" aria-hidden="true">✦</span>
            A clearer path from campus to career
          </div>
          <h1>
            Make your next move
            <span> with confidence.</span>
          </h1>
          <p className="hero-description">
            CareerTrack brings student growth and placement workflows together
            in one focused space — from building a stronger profile to keeping
            every opportunity in view.
          </p>
          <div className="landing-actions">
            <Link className="primary-link" to="/student/register">
              Get started as a student
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link className="secondary-link" to="/admin/login">
              Placement team sign in
            </Link>
          </div>
          <div className="hero-assurance">
            <ShieldCheck size={17} aria-hidden="true" />
            Designed for students and placement teams
          </div>
        </div>

        <div className="hero-art" aria-label="CareerTrack workflow overview">
          <div className="art-glow" />
          <div className="journey-card">
            <div className="journey-card-header">
              <div>
                <span className="overline">ONE CONNECTED WORKSPACE</span>
                <h2>Your career journey</h2>
              </div>
              <span className="journey-icon">
                <ChartNoAxesCombined size={20} aria-hidden="true" />
              </span>
            </div>
            <div className="journey-flow">
              <div className="journey-node">
                <span className="node-icon node-purple">
                  <GraduationCap size={19} aria-hidden="true" />
                </span>
                <div>
                  <strong>Build your profile</strong>
                  <span>Skills, education, and experience</span>
                </div>
                <span className="node-number">01</span>
              </div>
              <div className="journey-connector" />
              <div className="journey-node">
                <span className="node-icon node-blue">
                  <BriefcaseBusiness size={18} aria-hidden="true" />
                </span>
                <div>
                  <strong>Find opportunities</strong>
                  <span>Jobs and internships in one place</span>
                </div>
                <span className="node-number">02</span>
              </div>
              <div className="journey-connector" />
              <div className="journey-node">
                <span className="node-icon node-slate">
                  <ChartNoAxesCombined size={18} aria-hidden="true" />
                </span>
                <div>
                  <strong>Track your progress</strong>
                  <span>Applications, interviews, and updates</span>
                </div>
                <span className="node-number">03</span>
              </div>
            </div>
            <div className="journey-card-footer">
              <span className="footer-orbit" aria-hidden="true">
                <span /><span /><span />
              </span>
              <span>Every step, thoughtfully connected.</span>
            </div>
          </div>
          <span className="floating-label floating-label-top">
            <span className="floating-dot" />
            Student growth
          </span>
          <span className="floating-label floating-label-bottom">
            <span className="floating-dot floating-dot-purple" />
            Placement insight
          </span>
        </div>
      </section>

      <section className="workspaces" id="workspaces">
        <div className="section-heading">
          <span className="section-kicker">TWO PERSPECTIVES. ONE PURPOSE.</span>
          <h2>Built around the people moving careers forward.</h2>
          <p>A shared platform for student preparation and placement coordination.</p>
        </div>
        <div className="workspace-grid">
          <article className="workspace-card">
            <div className="workspace-card-top">
              <span className="workspace-icon student-icon">
                <GraduationCap size={21} aria-hidden="true" />
              </span>
              <span className="workspace-label">FOR STUDENTS</span>
            </div>
            <h3>Own your next step.</h3>
            <p>
              Bring your profile, opportunities, applications, and interview
              updates into a more organized career journey.
            </p>
            <FeatureList />
            <Link className="workspace-action" to="/student/login">
              Student sign in <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </article>
          <article className="workspace-card admin-card">
            <div className="workspace-card-top">
              <span className="workspace-icon admin-icon">
                <BriefcaseBusiness size={20} aria-hidden="true" />
              </span>
              <span className="workspace-label">FOR PLACEMENT TEAMS</span>
            </div>
            <h3>Make coordination clearer.</h3>
            <p>
              Keep recruitment activity, candidate reviews, interviews, and
              announcements connected for your team.
            </p>
            <ul className="feature-list">
              <li><span className="feature-check">✓</span><span>Coordinate opportunities and applications</span></li>
              <li><span className="feature-check">✓</span><span>Review candidates with useful context</span></li>
              <li><span className="feature-check">✓</span><span>Keep interviews and announcements in view</span></li>
            </ul>
            <Link className="workspace-action" to="/admin/login">
              Admin sign in <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </article>
        </div>
      </section>
      <footer className="site-footer">
        <Link className="footer-brand" to="/">
          <span className="footer-brand-mark"><GraduationCap size={17} /></span>
          CareerTrack
        </Link>
        <span>Student career and placement hub</span>
      </footer>
    </main>
  );
}

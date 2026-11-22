import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Container, List, ListItem, Link } from '@mui/material';
import SectionTitle from '@/components/ui/SectionTitle';
import { ASK_PATH } from '@/features/ask/askRoute';

const EMAIL = 'webmaster@nhfacts.com';

const Section: React.FC<{ title: string }> = ({ title }) => (
  // Headings under the page's own: the look of the other pages' titles, as h2s for screen readers and search engines
  <SectionTitle displayName={title} component="h2" sx={{ mt: 5 }} />
);

// The ways to use the site, under What's on the Site
const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600, mt: 3, mb: 1 }}>{children}</Typography>
);

const Bullets: React.FC<{ items: React.ReactNode[]; ordered?: boolean }> = ({ items, ordered = false }) => (
  <List component={ordered ? 'ol' : 'ul'} sx={{ listStyleType: ordered ? 'decimal' : 'disc', pl: 4, '& .MuiListItem-root': { display: 'list-item', py: ordered ? 0.5 : 0.25 } }}>
    {items.map((item, index) => <ListItem key={index}><Typography variant="body1">{item}</Typography></ListItem>)}
  </List>
);

// What the site's figures cover
const DATA: { topic: string; what: string }[] = [
  { topic: 'Academics', what: 'Test results in math, reading and science, by grade and student group' },
  { topic: 'Graduation and college', what: "Graduation rates, dropouts and graduates' plans after high school" },
  { topic: 'Financials', what: 'Cost per pupil, spending and revenue, assets and liabilities, and state aid' },
  { topic: 'Staff', what: "Teacher salaries, staff by role, teachers' education and average class size" },
  { topic: 'Enrollment', what: 'Students by grade and year, English learners and low-income students, and projections' },
  { topic: 'Safety', what: 'Bullying, harassment, suspensions and expulsions, restraints and seclusions, and truancy' },
  { topic: 'Education Freedom Accounts', what: 'EFA students by year and town, and their estimated state cost' },
];

/**
 * About Us: what the site is for; why it was started and by whom; what you can do on it, the Ask
 * first; where its data comes from; and how to help or get in touch
 */
const About: React.FC = () => {
  const link = (to: string, text: string) => <Link component={RouterLink} to={to} color="primary">{text}</Link>;
  const email = <Link href={`mailto:${EMAIL}`} color="primary">{EMAIL}</Link>;
  return (
    <Container maxWidth="lg">
      <SectionTitle displayName="About NH Education Facts" component="h1" />

      <Box sx={{ mb: 5 }}>
        <Typography variant="body1" sx={{ mb: 2 }}>
          NH Education Facts (www.nhfacts.com) brings public data about New Hampshire&apos;s schools together in one
          place and makes it easy to understand. You&apos;ll find figures for every school district and school,
          including charter and private schools, and for the state as a whole. Most of the data comes from
          the New Hampshire Department of Education.
        </Typography>

        <Typography variant="body1" sx={{ mb: 2 }}>
          It&apos;s here as a resource to help parents, taxpayers, school board members and educators understand how
          their schools are doing and make informed decisions, whether they&apos;re choosing a school, weighing a
          school budget at town meeting, or checking a claim they&apos;ve heard.
        </Typography>

        <Section title="The Story Behind NH Education Facts" />

        <Typography variant="body1">
          While helping the Jackson School Board evaluate high school options for its students, I found two problems:
        </Typography>

        <Bullets
          ordered
          items={[
            'A considerable amount of misinformation existed about the status and performance of our schools.',
            'The data needed to inform those discussions and decisions, mostly from the NH Department of Education, was extensive but hard to find, access and interpret.',
          ]}
        />

        <Typography variant="body1">
          So I started NH Education Facts as community service: to make that data easy to find and understand for
          communities across New Hampshire.
        </Typography>

        <Section title="Who We Are" />

        <Typography variant="body1">NH Education Facts is built and run by Michael Korthuis.</Typography>

        <Section title="What's on the Site" />

        <SubHeading>Ask a question</SubHeading>

        <Typography variant="body1">
          Ask about any school district, school or the state in your own words through the{' '}
          {link(ASK_PATH, 'Ask a Question')} feature. Answers are written by AI, with charts, tables and links to their sources, so check the numbers on the
          linked pages before relying on them.
        </Typography>

        <SubHeading>Look up a district or school</SubHeading>

        <Typography variant="body1">
          Every {link('/districts', 'school district')} and {link('/schools', 'school')} has an overview of its key
          figures beside the state&apos;s, and a page for each topic the state reports for it. Each private school has a
          page of what&apos;s known about it, from enrollment to tuition. Or search for any of them at the top of the page.
        </Typography>

        <SubHeading>Explore statewide data</SubHeading>

        <Typography variant="body1">
          The {link('/state', 'statewide pages')} show New Hampshire as a whole on each topic, and how it has changed
          over time.
        </Typography>

        <SubHeading>What the figures cover</SubHeading>

        <Typography variant="body1">For the state, each district and each school, where the state reports it:</Typography>

        <Bullets
          items={DATA.map(({ topic, what }) => <><strong>{topic}:</strong> {what}</>)}
        />

        <Section title="Our Commitment to Accuracy and Transparency" />

        <Typography variant="body1" sx={{ mb: 2 }}>
          Accuracy comes first. Most figures come from the New Hampshire Department of Education. Others come from
          federal sources (the U.S. Census Bureau, the National Center for Education Statistics and IRS Form 990
          filings) and other public records, such as the Children&apos;s Scholarship Fund&apos;s Education Freedom
          Account reports and private schools&apos; own websites for their tuition. The{' '}
          {link('/datasources', 'Data Sources')} page lists every source and how it&apos;s loaded.
        </Typography>

        <Typography variant="body1" sx={{ mb: 2 }}>
          The site&apos;s code is open source, so anyone can see exactly how the data is processed and presented: the{' '}
          <Link href="https://github.com/mkorthuis/education-backend" color="primary">backend</Link> and{' '}
          <Link href="https://github.com/mkorthuis/education-frontend" color="primary">frontend</Link> are on GitHub.
        </Typography>

        <Typography variant="body1" sx={{ mb: 2 }}>
          Our approach is strictly fact-based and apolitical. We present the data without opinion, so you can draw your
          own conclusions.
        </Typography>

        <Typography variant="body1">
          If you find a mistake, or a figure that doesn&apos;t match its source, please email {email}.
        </Typography>

        <Section title="Help Improve NH Education Facts" />

        <Typography variant="body1">NH Education Facts is growing, and we welcome your help:</Typography>

        <Bullets
          items={[
            <><strong>Developers:</strong> Add features or fix bugs in the backend and frontend code on GitHub.</>,
            <><strong>Users and data enthusiasts:</strong> Report bugs, suggest features, point out data discrepancies or help check figures.</>,
            <><strong>Spread the word:</strong> Share www.nhfacts.com with others who could use easy access to school data.</>,
          ]}
        />

        <Section title="Future Plans" />

        <Typography variant="body1">We&apos;re continuously working to improve NH Education Facts. Next, we plan to add:</Typography>

        <Bullets
          items={[
            <>Curated side-by-side comparisons of districts and schools on the site&apos;s pages (not just through the {link(ASK_PATH, 'Ask a Question')} feature)</>,
            "National and state-by-state comparisons of test results and school funding on the site's pages",
          ]}
        />

        <Typography variant="body1">Longer term, if there&apos;s interest, we hope to:</Typography>

        <Bullets items={['Add context from parents, administrators and taxpayers', 'Cover data from other New Hampshire public services']} />

        <Section title="Contact Us" />

        <Typography variant="body1">
          Questions, feedback or suggestions? Email {email}, or see the {link('/faq', 'FAQ')}.
        </Typography>
      </Box>
    </Container>
  );
};

export default About;

import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Container, Link } from '@mui/material';
import SectionTitle from '@/components/ui/SectionTitle';

const EMAIL = 'webmaster@nhfacts.com';

/** An email to the site, its subject filled in so messages can be sorted by why they were sent */
const mail = (subject: string, text: string) => (
  <Link href={`mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`} color="primary">{text}</Link>
);

const page = (to: string, text: string) => <Link component={RouterLink} to={to} color="primary">{text}</Link>;

const Reason: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Box sx={{ mt: 3 }}>
    <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1 }}>{title}</Typography>
    <Typography variant="body1">{children}</Typography>
  </Box>
);

/**
 * Contact Us: the address, and the reasons people write, each with what to include: a mistake to
 * correct first, then a question (after the pages that may answer it), a suggestion, or help.
 * The FAQ isn't pointed to yet.
 */
const Contact: React.FC = () => (
  <Container maxWidth="lg">
    <SectionTitle displayName="Contact Us" component="h1" />

    <Box sx={{ mb: 5 }}>
      <Typography variant="body1">
        NH Education Facts is built and run by Michael Korthuis. The best way to reach me is email:{' '}
        <Link href={`mailto:${EMAIL}`} color="primary">{EMAIL}</Link>.
      </Typography>

      <Reason title="Report a mistake">
        I make mistakes. If a figure looks wrong, please {mail('Correction', 'email a correction')} with the page URL
        and what looks wrong. I&apos;ll check it against the source and correct any errors.
      </Reason>

      <Reason title="Ask about the data">
        The {page('/datasources', 'Data Sources')} page shows where the site&apos;s data comes from. For questions about a
        district&apos;s or school&apos;s figures, try the {page('/ask', 'Ask a Question')} feature. For anything else,{' '}
        {mail('Question', 'email a question')}.
      </Reason>

      <Reason title="Suggest an idea">
        Ideas for new data, features or improvements are welcome. {mail('Suggestion', 'Email a suggestion')}.
      </Reason>

      <Reason title="Help out">
        I&apos;d welcome help maintaining the site. {mail('Help', 'Email me')} if you&apos;d like to help. The code is on
        GitHub (<Link href="https://github.com/mkorthuis/education-backend" color="primary">backend</Link>/
        <Link href="https://github.com/mkorthuis/education-frontend" color="primary">frontend</Link>). Sharing{' '}
        {page('/', 'nhfacts.com')} with others who could use it helps too.
      </Reason>
    </Box>
  </Container>
);

export default Contact;

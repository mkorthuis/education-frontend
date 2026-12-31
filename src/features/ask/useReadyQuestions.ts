import { useEffect, useState } from 'react';
import { AskPlace } from '@/services/api/endpoints/ask';

/** A question about a district whose saved answer has been checked against its sources */
export interface ReadyQuestion {
  question: string;
  /** Its answer's share_id: /district/319/ask/N9VlXtHLAJ opens it at once, with nothing to wait for */
  chat: string;
}

const NONE: ReadyQuestion[] = [];

/**
 * A district's ready questions, for its Ask page before anything is asked. readyQuestions.json lists
 * them by district id; add one only once its answer has been read against its sources. Links to answers
 * last a year, so refresh them each fall.
 */
export const useReadyQuestions = (place: AskPlace | null): ReadyQuestion[] => {
  const districtId = place?.kind === 'district' ? String(place.id) : null;
  const [loaded, setLoaded] = useState<{ districtId: string; questions: ReadyQuestion[] } | null>(null);
  useEffect(() => {
    if (!districtId) return undefined;
    let current = true;
    // Its own file, so only Ask pages load it
    import('./readyQuestions.json').then(file => {
      if (current) setLoaded({ districtId, questions: (file.default as Record<string, ReadyQuestion[]>)[districtId] ?? NONE });
    }).catch(() => { /* The page's other examples still show */ });
    return () => { current = false; };
  }, [districtId]);
  return loaded && loaded.districtId === districtId ? loaded.questions : NONE;
};

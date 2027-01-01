import { HelpTopicByLocale } from '@/features/help/components/help-topic-by-locale';

import { HelpLinkConceptsEn } from './topic.en';
import { HelpLinkConceptsFr } from './topic.fr';
import { HelpLinkConceptsRu } from './topic.ru';

export function HelpLinkConcepts() {
  return <HelpTopicByLocale ru={HelpLinkConceptsRu} en={HelpLinkConceptsEn} fr={HelpLinkConceptsFr} />;
}

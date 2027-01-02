import { useWindowSize } from '@/hooks/use-window-size';

import { HelpConceptOSS } from '../../items/cc/help-concept-oss';
import { HelpConceptPropagation } from '../../items/cc/help-concept-propagation';
import { HelpConceptRelations } from '../../items/cc/help-concept-relations';
import { HelpConceptRelativization } from '../../items/cc/help-concept-relativization';
import { HelpConceptRSModel } from '../../items/cc/help-concept-rsmodel';
import { HelpConceptStructuring } from '../../items/cc/help-concept-structuring';
import { HelpConceptSynthesis } from '../../items/cc/help-concept-synthesis';
import { HelpConceptSystem } from '../../items/cc/help-concept-system';
import { HelpCstAttributes } from '../../items/cc/help-cst-attributes';
import { HelpAPI } from '../../items/info/help-api';
import { HelpContributors } from '../../items/info/help-contributors';
import { HelpPrivacy } from '../../items/info/help-privacy';
import { HelpRules } from '../../items/info/help-rules';
import { HelpAccess } from '../../items/root/help-access';
import { HelpAssistant } from '../../items/root/help-assistant';
import { HelpConcept } from '../../items/root/help-concept';
import { HelpExteor } from '../../items/root/help-exteor';
import { HelpInfo } from '../../items/root/help-info';
import { HelpInterface } from '../../items/root/help-interface';
import { HelpMain } from '../../items/root/help-main';
import { HelpRSLang } from '../../items/root/help-rslang';
import { HelpTerminologyControl } from '../../items/root/help-terminology-control';
import { HelpThesaurus } from '../../items/root/help-thesaurus';
import { HelpVersions } from '../../items/root/help-versions';
import { HelpRSLangCorrect } from '../../items/rslang/help-rslang-correct';
import { HelpRSLangExpressionArithmetic } from '../../items/rslang/help-rslang-expression-arithmetic';
import { HelpRSLangExpressionDeclarative } from '../../items/rslang/help-rslang-expression-declarative';
import { HelpRSLangExpressionImperative } from '../../items/rslang/help-rslang-expression-imperative';
import { HelpRSLangExpressionLogic } from '../../items/rslang/help-rslang-expression-logic';
import { HelpRSLangExpressionParameter } from '../../items/rslang/help-rslang-expression-parameter';
import { HelpRSLangExpressionQuantor } from '../../items/rslang/help-rslang-expression-quantor';
import { HelpRSLangExpressionRecursive } from '../../items/rslang/help-rslang-expression-recursive';
import { HelpRSLangExpressionSet } from '../../items/rslang/help-rslang-expression-set';
import { HelpRSLangExpressionStructure } from '../../items/rslang/help-rslang-expression-structure';
import { HelpRSLangInterpret } from '../../items/rslang/help-rslang-interpret';
import { HelpRSLangLiterals } from '../../items/rslang/help-rslang-literals';
import { HelpRSLangOperations } from '../../items/rslang/help-rslang-operations';
import { HelpRSLangTemplates } from '../../items/rslang/help-rslang-templates';
import { HelpRSLangTypification } from '../../items/rslang/help-rslang-typification';
import { HelpCstClass } from '../../items/ui/help-cst-class';
import { HelpCstStatus } from '../../items/ui/help-cst-status';
import { HelpFormulaTree } from '../../items/ui/help-formula-tree';
import { HelpLibrary } from '../../items/ui/help-library';
import { HelpLinkConcepts } from '../../items/ui/help-link-concepts';
import { HelpOssCard } from '../../items/ui/help-oss-card';
import { HelpOssGraph } from '../../items/ui/help-oss-graph';
import { HelpOssSidebar } from '../../items/ui/help-oss-sidebar';
import { HelpRelocateCst } from '../../items/ui/help-relocate-cst';
import { HelpRSModelBinding } from '../../items/ui/help-rsmodel-binding';
import { HelpRSModelCard } from '../../items/ui/help-rsmodel-card';
import { HelpRSModelEvaluator } from '../../items/ui/help-rsmodel-evaluator';
import { HelpRSModelList } from '../../items/ui/help-rsmodel-list';
import { HelpRSModelMenu } from '../../items/ui/help-rsmodel-menu';
import { HelpRSModelStatus } from '../../items/ui/help-rsmodel-status';
import { HelpRSModelValue } from '../../items/ui/help-rsmodel-value';
import { HelpRSModelValueEdit } from '../../items/ui/help-rsmodel-value-edit';
import { HelpSchemaCard } from '../../items/ui/help-schema-card';
import { HelpSchemaEditor } from '../../items/ui/help-schema-editor';
import { HelpSchemaGraph } from '../../items/ui/help-schema-graph';
import { HelpSchemaList } from '../../items/ui/help-schema-list';
import { HelpSchemaMenu } from '../../items/ui/help-schema-menu';
import { HelpStructurePlanner } from '../../items/ui/help-structure-planner';
import { HelpSubstitutions } from '../../items/ui/help-substitutions';
import { HelpTypeGraph } from '../../items/ui/help-type-graph';
import { HelpTopic } from '../../models/help-topic';

// PDF Viewer setup
const OFFSET_X_SMALL = 32;
const OFFSET_X_LARGE = 280;

const MIN_SIZE_SMALL = 300;
const MIN_SIZE_LARGE = 600;

interface TopicPageProps {
  topic: HelpTopic;
  popover?: boolean;
}

export function TopicPage({ topic, popover }: TopicPageProps) {
  const size = useWindowSize();
  return (
    <div className={popover ? 'dense mb-2' : 'text-left sm:text-justify'}>
      <TopicPageContent topic={topic} isSmall={size.isSmall} />
    </div>
  );
}

function TopicPageContent({ topic, isSmall }: { topic: HelpTopic; isSmall: boolean }) {
  if (topic === HelpTopic.MAIN) return <HelpMain />;
  if (topic === HelpTopic.THESAURUS) return <HelpThesaurus />;

  if (topic === HelpTopic.INTERFACE) return <HelpInterface />;
  if (topic === HelpTopic.UI_LIBRARY) return <HelpLibrary />;
  if (topic === HelpTopic.UI_SCHEMA_MENU) return <HelpSchemaMenu />;
  if (topic === HelpTopic.UI_MODEL_MENU) return <HelpRSModelMenu />;
  if (topic === HelpTopic.UI_SCHEMA_CARD) return <HelpSchemaCard />;
  if (topic === HelpTopic.UI_SCHEMA_LIST) return <HelpSchemaList />;
  if (topic === HelpTopic.UI_SCHEMA_EDITOR) return <HelpSchemaEditor />;
  if (topic === HelpTopic.UI_STRUCTURE_PLANNER) return <HelpStructurePlanner />;
  if (topic === HelpTopic.UI_MODEL_CARD) return <HelpRSModelCard />;
  if (topic === HelpTopic.UI_MODEL_LIST) return <HelpRSModelList />;
  if (topic === HelpTopic.UI_MODEL_VALUE) return <HelpRSModelValue />;
  if (topic === HelpTopic.UI_MODEL_VALUE_EDIT) return <HelpRSModelValueEdit />;
  if (topic === HelpTopic.UI_MODEL_EVALUATOR) return <HelpRSModelEvaluator />;
  if (topic === HelpTopic.UI_EVAL_STATUS) return <HelpRSModelStatus />;
  if (topic === HelpTopic.UI_MODEL_BINDING) return <HelpRSModelBinding />;
  if (topic === HelpTopic.UI_GRAPH_TERM) return <HelpSchemaGraph />;
  if (topic === HelpTopic.UI_FORMULA_TREE) return <HelpFormulaTree />;
  if (topic === HelpTopic.UI_TYPE_GRAPH) return <HelpTypeGraph />;
  if (topic === HelpTopic.UI_CST_STATUS) return <HelpCstStatus />;
  if (topic === HelpTopic.UI_CST_CLASS) return <HelpCstClass />;
  if (topic === HelpTopic.UI_OSS_GRAPH) return <HelpOssGraph />;
  if (topic === HelpTopic.UI_OSS_SIDEBAR) return <HelpOssSidebar />;
  if (topic === HelpTopic.UI_OSS_CARD) return <HelpOssCard />;
  if (topic === HelpTopic.UI_LINK_CONCEPTS) return <HelpLinkConcepts />;
  if (topic === HelpTopic.UI_SUBSTITUTIONS) return <HelpSubstitutions />;
  if (topic === HelpTopic.UI_RELOCATE_CST) return <HelpRelocateCst />;

  if (topic === HelpTopic.CONCEPTUAL) return <HelpConcept />;
  if (topic === HelpTopic.CC_SYSTEM) return <HelpConceptSystem />;
  if (topic === HelpTopic.CC_RSMODEL) return <HelpConceptRSModel />;
  if (topic === HelpTopic.CC_CONSTITUENTA) return <HelpCstAttributes />;
  if (topic === HelpTopic.CC_RELATIONS) return <HelpConceptRelations />;
  if (topic === HelpTopic.CC_SYNTHESIS) return <HelpConceptSynthesis />;
  if (topic === HelpTopic.CC_RELATIVIZATION) return <HelpConceptRelativization />;
  if (topic === HelpTopic.CC_STRUCTURING) return <HelpConceptStructuring />;
  if (topic === HelpTopic.CC_OSS) return <HelpConceptOSS />;
  if (topic === HelpTopic.CC_PROPAGATION) return <HelpConceptPropagation />;

  if (topic === HelpTopic.RSLANG) return <HelpRSLang />;
  if (topic === HelpTopic.RSL_LITERALS) return <HelpRSLangLiterals />;
  if (topic === HelpTopic.RSL_TYPIFICATION) return <HelpRSLangTypification />;
  if (topic === HelpTopic.RSL_EXPRESSION_LOGIC) return <HelpRSLangExpressionLogic />;
  if (topic === HelpTopic.RSL_EXPRESSION_SET) return <HelpRSLangExpressionSet />;
  if (topic === HelpTopic.RSL_EXPRESSION_STRUCTURE) return <HelpRSLangExpressionStructure />;
  if (topic === HelpTopic.RSL_EXPRESSION_ARITHMETIC) return <HelpRSLangExpressionArithmetic />;
  if (topic === HelpTopic.RSL_EXPRESSION_QUANTOR) return <HelpRSLangExpressionQuantor />;
  if (topic === HelpTopic.RSL_EXPRESSION_DECLARATIVE) return <HelpRSLangExpressionDeclarative />;
  if (topic === HelpTopic.RSL_EXPRESSION_IMPERATIVE) return <HelpRSLangExpressionImperative />;
  if (topic === HelpTopic.RSL_EXPRESSION_RECURSIVE) return <HelpRSLangExpressionRecursive />;
  if (topic === HelpTopic.RSL_EXPRESSION_PARAMETER) return <HelpRSLangExpressionParameter />;
  if (topic === HelpTopic.RSL_CORRECT) return <HelpRSLangCorrect />;
  if (topic === HelpTopic.RSL_INTERPRET) return <HelpRSLangInterpret />;
  if (topic === HelpTopic.RSL_OPERATIONS) return <HelpRSLangOperations />;
  if (topic === HelpTopic.RSL_TEMPLATES) return <HelpRSLangTemplates />;

  if (topic === HelpTopic.TERM_CONTROL) return <HelpTerminologyControl />;
  if (topic === HelpTopic.ACCESS) return <HelpAccess />;
  if (topic === HelpTopic.VERSIONS) return <HelpVersions />;
  if (topic === HelpTopic.ASSISTANT) return <HelpAssistant />;

  if (topic === HelpTopic.INFO) return <HelpInfo />;
  if (topic === HelpTopic.INFO_RULES) return <HelpRules />;
  if (topic === HelpTopic.INFO_PRIVACY)
    return (
      <HelpPrivacy
        offsetXpx={isSmall ? OFFSET_X_SMALL : OFFSET_X_LARGE}
        minWidth={isSmall ? MIN_SIZE_SMALL : MIN_SIZE_LARGE}
      />
    );
  if (topic === HelpTopic.INFO_API) return <HelpAPI />;

  if (topic === HelpTopic.CONTRIBUTORS) return <HelpContributors />;
  if (topic === HelpTopic.EXTEOR) return <HelpExteor />;
  return null;
}

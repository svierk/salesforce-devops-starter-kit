import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import MermaidDiagram from './components/MermaidDiagram.vue';
import SiteBackground from './components/SiteBackground.vue';
import StrategyWizard from './components/StrategyWizard.vue';
import './custom.css';
import './raised.css';

export default {
  extends: DefaultTheme,
  // The living background is behind every page (SiteBackground.vue).
  Layout: () => h(DefaultTheme.Layout, null, { 'layout-top': () => h(SiteBackground) }),
  enhanceApp({ app }) {
    // Target of the ```mermaid fence hook in config.mts.
    app.component('MermaidDiagram', MermaidDiagram);
    // Used by docs/strategy/index.md - the guided questionnaire that routes a
    // reader to one of the five blueprints.
    app.component('StrategyWizard', StrategyWizard);
  }
};

import React from 'react';

export default class ChatbotErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('Chatbot rendering error:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="chatbot chatbot--unavailable"><section className="chatbot-panel chatbot-recovery" role="dialog" aria-label="AI Assistant recovery"><header><strong>AI Assistant</strong></header><div className="chatbot-messages"><div className="chatbot-message error"><p>The assistant had a display problem. Your website is still available. Please retry your message.</p><button type="button" onClick={() => this.setState({ failed: false })}>Retry</button></div></div><footer>Powered by ANOVA Technologies</footer></section><button className="chatbot-launcher" type="button" onClick={() => this.setState({ failed: false })}>AI Assistant</button></div>;
  }
}

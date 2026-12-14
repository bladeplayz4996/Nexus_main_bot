import React from 'react';

// A failed module must not unmount navigation or unrelated editors.
export default class WorkspaceErrorBoundary extends React.Component {
  state={failed:false,attempt:0};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error){console.error('Nexus workspace render failed:',error?.message??'Unknown error');}
  render(){
    if(this.state.failed)return <section role="alert" className="panel"><h2>Unable to open this workspace</h2><p>The module could not render. Retry, or choose another module from the navigation. Saved data has not been changed.</p><button type="button" className="secondary" onClick={()=>this.setState(s=>({failed:false,attempt:s.attempt+1}))}>Retry workspace</button></section>;
    return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
  }
}

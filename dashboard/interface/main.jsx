import "./design/card_fonts.css";
import "./design/boot.js";
import React,{useEffect,useState} from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import PublicFormPage from './shared/public_form_ui.jsx';
import './styles.css';
import './design/tokens.css';
import './design/revamp.css';
import './design/workspace-responsive.css';

import {SaveDock} from './shared/save_feedback.jsx';
createRoot(document.getElementById('root')).render(<><SaveDock/>{/^\/forms\/\d{17,22}\/[a-f0-9-]{36}(?:\/submissions)?$/.test(location.pathname)?<PublicFormPage/>:<App/>}</>);

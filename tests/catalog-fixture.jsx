import React from 'react';
import { createRoot } from 'react-dom/client';
import ProductsPage from '../src/pages/ProductsPage.jsx';
import '../src/index.css';
createRoot(document.getElementById('root')).render(<ProductsPage onOpenBook={() => {}} />);

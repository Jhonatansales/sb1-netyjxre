import React, { useState } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import VideoCarousel from './components/VideoCarousel';
import ProductGrid from './components/ProductGrid';
import ContentSection from './components/ContentSection';
import TestimonialsSection from './components/TestimonialsSection';
import Footer from './components/Footer';
import Checkout from './components/Checkout';
import Modal from './components/Modal';
import Cart from './components/Cart';
import SupportPages from './components/SupportPages';
import { CartProvider } from './hooks/useCart.tsx';
import { Product } from './types/Product';
import { PRODUCTS } from './utils/constants';

type ViewMode = 'landing' | 'checkout' | 'support';

function App() {
  const [currentView, setCurrentView] = useState<ViewMode>('landing');
  const [supportPage, setSupportPage] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modal, setModal] = useState({ isOpen: false, title: '', message: '' });
  const [isCartOpen, setIsCartOpen] = useState(false);

  const handleNavigate = (section: string) => {
    const supportPages = ['faq', 'shipping', 'returns', 'warranty', 'contact'];
    
    if (supportPages.includes(section)) {
      setSupportPage(section);
      setCurrentView('support');
      window.scrollTo(0, 0);
    } else if (section === 'home') {
      setCurrentView('landing');
      window.scrollTo(0, 0);
    } else if (section === 'products') {
      const productsElement = document.getElementById('products-section');
      if (productsElement) {
        productsElement.scrollIntoView({ behavior: 'smooth' });
      }
    } else if (section === 'recipes' || section === 'faq' || section === 'testimonials') {
      const contentElement = document.getElementById('content-section');
      if (contentElement) {
        contentElement.scrollIntoView({ behavior: 'smooth' });
        // Set the active tab after scrolling
        setTimeout(() => {
          const event = new CustomEvent('setActiveTab', { detail: section });
          window.dispatchEvent(event);
        }, 500);
      }
    }
  };

  const handleBuyClick = (product: Product) => {
    setSelectedProduct(product);
    setCurrentView('checkout');
    window.scrollTo(0, 0);
  };

  const handleBackToStore = () => {
    setCurrentView('landing');
    setSelectedProduct(null);
    setSupportPage('');
    window.scrollTo(0, 0);
  };

  const handleOrderComplete = (title: string, message: string) => {
    setModal({ isOpen: true, title, message });
  };

  const closeModal = () => {
    setModal({ isOpen: false, title: '', message: '' });
  };

  if (currentView === 'support') {
    return (
      <>
        <SupportPages 
          currentPage={supportPage}
          onBack={handleBackToStore}
        />
        <Modal 
          isOpen={modal.isOpen}
          onClose={closeModal}
          title={modal.title}
          message={modal.message}
        />
      </>
    );
  }

  if (currentView === 'checkout' && selectedProduct) {
    return (
      <>
        <Checkout 
          product={selectedProduct}
          onBack={handleBackToStore}
          onOrderComplete={handleOrderComplete}
        />
        <Modal 
          isOpen={modal.isOpen}
          onClose={closeModal}
          title={modal.title}
          message={modal.message}
        />
      </>
    );
  }

  return (
    <CartProvider>
      <div className="min-h-screen bg-gray-50">
        <Header onNavigate={handleNavigate} onCartOpen={() => setIsCartOpen(true)} />
        <Hero onNavigate={handleNavigate} />
        <VideoCarousel />
        <div id="products-section">
          <ProductGrid products={PRODUCTS} onBuyClick={handleBuyClick} />
        </div>
        <TestimonialsSection />
        <div id="content-section">
          <ContentSection />
        </div>
        <Footer onNavigate={handleNavigate} />
        <Cart 
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          onCheckout={handleBuyClick}
        />
        <Modal 
          isOpen={modal.isOpen}
          onClose={closeModal}
          title={modal.title}
          message={modal.message}
        />
      </div>
    </CartProvider>
  );
}

export default App;
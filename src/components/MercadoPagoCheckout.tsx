import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, CreditCard, QrCode, Copy, ExternalLink, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Product, CheckoutFormData } from '../types/Product';
import LoadingSpinner from './LoadingSpinner';

declare global {
  interface Window {
    MercadoPago: any;
    cardPaymentBrickController: any;
  }
}

interface MercadoPagoCheckoutProps {
  product: Product;
  formData: CheckoutFormData;
  total: number;
  onBack: () => void;
  onOrderComplete: (title: string, message: string) => void;
}

export default function MercadoPagoCheckout({ 
  product, 
  formData, 
  total, 
  onBack, 
  onOrderComplete 
}: MercadoPagoCheckoutProps) {
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'pix' | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pixData, setPixData] = useState<any>(null);
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [mpLoaded, setMpLoaded] = useState(false);
  const cardContainerRef = useRef<HTMLDivElement>(null);
  const mpRef = useRef<any>(null);
  const bricksBuilderRef = useRef<any>(null);

  useEffect(() => {
    // Verificar se o script do Mercado Pago foi carregado
    const checkMercadoPago = () => {
      if (window.MercadoPago) {
        console.log('Mercado Pago SDK carregado');
        try {
          mpRef.current = new window.MercadoPago('TEST-fc2382bf-30e5-40e6-b2a5-872f97cec234', {
            locale: 'pt-BR'
          });
          bricksBuilderRef.current = mpRef.current.bricks();
          setMpLoaded(true);
          console.log('Mercado Pago inicializado com sucesso');
        } catch (error) {
          console.error('Erro ao inicializar Mercado Pago:', error);
          onOrderComplete('Erro', 'Não foi possível carregar o sistema de pagamentos. Recarregue a página e tente novamente.');
        }
      } else {
        console.log('Aguardando carregamento do Mercado Pago SDK...');
        setTimeout(checkMercadoPago, 500);
      }
    };

    checkMercadoPago();
  }, []);

  const renderCardPaymentBrick = async () => {
    if (!bricksBuilderRef.current || !cardContainerRef.current) {
      console.error('Mercado Pago não foi carregado corretamente');
      onOrderComplete('Erro', 'Sistema de pagamentos não carregado. Recarregue a página.');
      return;
    }

    // Limpar container anterior
    cardContainerRef.current.innerHTML = '';

    const settings = {
      initialization: {
        amount: total,
        payer: {
          email: formData.email,
          first_name: formData.fullname.split(' ')[0] || 'Cliente',
          last_name: formData.fullname.split(' ').slice(1).join(' ') || 'Utilar',
          identification: {
            type: 'CPF',
            number: formData.cpf.replace(/\D/g, '') || '11111111111'
          }
        }
      },
      callbacks: {
        onReady: () => {
          console.log('Payment Brick carregado com sucesso');
        },
        onError: (error: any) => {
          console.error('Erro no Payment Brick:', error);
          onOrderComplete('Erro no Pagamento', 'Erro ao carregar formulário de pagamento. Tente novamente.');
        },
        onSubmit: async (formData: any) => {
          console.log('Dados do formulário recebidos:', formData);
          setIsProcessing(true);
          
          try {
            const paymentData = {
              token: formData.token,
              issuer_id: formData.issuer_id,
              payment_method_id: formData.payment_method_id,
              transaction_amount: total,
              installments: formData.installments,
              description: `Compra de ${product.name} - Utilar`,
              payer: {
                email: formData.payer.email,
                identification: {
                  type: formData.payer.identification.type,
                  number: formData.payer.identification.number,
                },
              },
            };

            console.log('Enviando dados para o servidor:', paymentData);

            const response = await fetch('http://localhost:3001/process_payment', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(paymentData),
            });

            const result = await response.json();
            console.log('Resposta do servidor:', result);

            if (response.ok) {
              setPaymentId(result.id);
              setPaymentStatus(result.status);
              
              if (result.status === 'approved') {
                onOrderComplete('Pagamento Aprovado!', `Seu pagamento foi aprovado! ID: ${result.id}`);
              } else if (result.status === 'pending') {
                onOrderComplete('Pagamento Pendente', `Pagamento em análise. ID: ${result.id}`);
              } else {
                onOrderComplete('Pagamento Rejeitado', `Pagamento rejeitado. Tente com outro cartão.`);
              }
            } else {
              throw new Error(result.message || 'Erro no processamento');
            }
          } catch (error) {
            console.error('Erro ao processar pagamento:', error);
            onOrderComplete('Erro no Pagamento', 'Não foi possível processar o pagamento. Verifique os dados e tente novamente.');
          } finally {
            setIsProcessing(false);
          }
        },
      },
      customization: {
        visual: {
          style: {
            theme: 'bootstrap',
          }
        },
        paymentMethods: {
          creditCard: 'all',
          debitCard: 'all',
        }
      }
    };

    try {
      console.log('Criando Payment Brick...');
      window.cardPaymentBrickController = await bricksBuilderRef.current.create(
        'cardPayment', 
        'cardPaymentBrick_container', 
        settings
      );
      console.log('Payment Brick criado com sucesso');
    } catch (error) {
      console.error('Erro ao criar Payment Brick:', error);
      onOrderComplete('Erro', 'Não foi possível carregar o formulário de pagamento.');
    }
  };

  const handlePixPayment = async () => {
    setIsProcessing(true);
    
    try {
      const pixPaymentData = {
        amount: total,
        email: formData.email,
        description: `Compra de ${product.name} - Utilar`,
        payer_info: {
          first_name: formData.fullname.split(' ')[0] || 'Cliente',
          last_name: formData.fullname.split(' ').slice(1).join(' ') || 'Utilar',
          cpf: formData.cpf.replace(/\D/g, '') || '11111111111'
        }
      };

      console.log('Criando pagamento PIX:', pixPaymentData);

      const response = await fetch('http://localhost:3001/create_pix_payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(pixPaymentData),
      });

      const result = await response.json();
      console.log('Resposta PIX:', result);

      if (response.ok) {
        setPixData(result);
        setPaymentId(result.id);
        setPaymentStatus(result.status);
        
        // Iniciar polling para verificar status
        startPaymentStatusPolling(result.id);
      } else {
        throw new Error(result.message || 'Erro ao gerar PIX');
      }
    } catch (error) {
      console.error('Erro ao gerar PIX:', error);
      onOrderComplete('Erro no PIX', 'Não foi possível gerar o PIX. Tente novamente.');
    } finally {
      setIsProcessing(false);
    }
  };

  const startPaymentStatusPolling = (paymentId: string) => {
    const pollInterval = setInterval(async () => {
      try {
        const response = await fetch(`http://localhost:3001/payment_status/${paymentId}`);
        const result = await response.json();
        
        console.log('Status do pagamento:', result);
        
        if (result.status === 'approved') {
          clearInterval(pollInterval);
          setPaymentStatus('approved');
          onOrderComplete('Pagamento PIX Aprovado!', `Pagamento confirmado! ID: ${result.id}`);
        } else if (result.status === 'cancelled' || result.status === 'rejected') {
          clearInterval(pollInterval);
          setPaymentStatus(result.status);
          onOrderComplete('Pagamento PIX Cancelado', 'O pagamento foi cancelado ou expirou.');
        }
      } catch (error) {
        console.error('Erro ao verificar status:', error);
      }
    }, 5000);

    // Parar polling após 10 minutos
    setTimeout(() => {
      clearInterval(pollInterval);
    }, 600000);
  };

  const copyPixCode = () => {
    if (pixData?.qr_code) {
      navigator.clipboard.writeText(pixData.qr_code);
      const button = document.getElementById('copy-pix-button');
      if (button) {
        const originalText = button.innerHTML;
        button.innerHTML = '<svg class="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Copiado!';
        setTimeout(() => {
          button.innerHTML = originalText;
        }, 2000);
      }
    }
  };

  const handleMethodSelection = (method: 'card' | 'pix') => {
    if (!mpLoaded && method === 'card') {
      onOrderComplete('Erro', 'Sistema de pagamentos ainda carregando. Aguarde alguns segundos e tente novamente.');
      return;
    }

    setPaymentMethod(method);
    setPixData(null);
    setPaymentStatus(null);
    
    if (method === 'card') {
      setTimeout(() => renderCardPaymentBrick(), 100);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <button 
            onClick={onBack}
            className="mb-8 flex items-center text-blue-600 hover:text-blue-800 transition-colors duration-200"
          >
            <ArrowLeft size={20} className="mr-2" />
            Voltar
          </button>

          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-800 mb-4">Pagamento Seguro</h1>
            <div className="bg-gray-50 rounded-lg p-4 mb-6">
              <div className="flex justify-between items-center">
                <span className="text-lg text-gray-600">Total a pagar:</span>
                <span className="text-2xl font-bold text-green-600">R$ {total.toFixed(2)}</span>
              </div>
            </div>
            {!mpLoaded && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                <div className="flex items-center justify-center">
                  <LoadingSpinner />
                  <span className="ml-3 text-yellow-800">Carregando sistema de pagamentos...</span>
                </div>
              </div>
            )}
          </div>

          {!paymentMethod && mpLoaded && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <button
                onClick={() => handleMethodSelection('card')}
                className="p-8 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all duration-200 group"
              >
                <CreditCard size={48} className="mx-auto mb-4 text-gray-400 group-hover:text-blue-500" />
                <h3 className="text-xl font-bold text-gray-800 mb-2">Cartão de Crédito</h3>
                <p className="text-gray-600">Pague com segurança usando seu cartão</p>
                <div className="mt-4 text-sm text-gray-500">
                  Parcelamento em até 12x sem juros
                </div>
              </button>

              <button
                onClick={() => handleMethodSelection('pix')}
                className="p-8 border-2 border-gray-200 rounded-xl hover:border-green-500 hover:bg-green-50 transition-all duration-200 group"
              >
                <QrCode size={48} className="mx-auto mb-4 text-gray-400 group-hover:text-green-500" />
                <h3 className="text-xl font-bold text-gray-800 mb-2">PIX</h3>
                <p className="text-gray-600">Pagamento instantâneo via PIX</p>
                <div className="mt-4 text-sm text-gray-500">
                  Aprovação imediata
                </div>
              </button>
            </div>
          )}

          {paymentMethod === 'card' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-800">Pagamento com Cartão</h2>
                <button
                  onClick={() => setPaymentMethod(null)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  Alterar método
                </button>
              </div>
              
              <div className="bg-gray-50 rounded-lg p-4">
                <div ref={cardContainerRef} id="cardPaymentBrick_container"></div>
              </div>
              
              {isProcessing && (
                <div className="text-center py-8">
                  <LoadingSpinner />
                  <p className="mt-4 text-gray-600">Processando seu pagamento...</p>
                  <p className="text-sm text-gray-500 mt-2">Não feche esta página</p>
                </div>
              )}
            </div>
          )}

          {paymentMethod === 'pix' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-800">Pagamento via PIX</h2>
                <button
                  onClick={() => setPaymentMethod(null)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  Alterar método
                </button>
              </div>

              {!pixData && !isProcessing && (
                <div className="text-center">
                  <button
                    onClick={handlePixPayment}
                    className="bg-green-600 hover:bg-green-700 text-white font-bold py-4 px-8 rounded-lg text-lg transition-colors duration-200"
                  >
                    Gerar PIX
                  </button>
                </div>
              )}

              {isProcessing && (
                <div className="text-center py-8">
                  <LoadingSpinner />
                  <p className="mt-4 text-gray-600">Gerando seu PIX...</p>
                </div>
              )}

              {pixData && (
                <div className="bg-gray-50 rounded-xl p-8">
                  <div className="text-center mb-6">
                    <h3 className="text-xl font-bold text-gray-800 mb-2">PIX gerado com sucesso!</h3>
                    <p className="text-gray-600">Escaneie o QR Code ou copie o código:</p>
                  </div>

                  <div className="flex flex-col lg:flex-row gap-8 items-center">
                    <div className="flex-shrink-0">
                      <img 
                        src={`data:image/png;base64,${pixData.qr_code_base64}`} 
                        alt="QR Code PIX" 
                        className="w-64 h-64 border-2 border-gray-200 rounded-lg"
                      />
                    </div>

                    <div className="flex-1 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Código PIX (Copia e Cola):
                        </label>
                        <div className="flex">
                          <input
                            type="text"
                            value={pixData.qr_code}
                            readOnly
                            className="flex-1 p-3 border border-gray-300 rounded-l-lg bg-gray-50 text-sm"
                          />
                          <button
                            id="copy-pix-button"
                            onClick={copyPixCode}
                            className="px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-r-lg transition-colors duration-200 flex items-center"
                          >
                            <Copy size={16} className="mr-2" />
                            Copiar
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-center">
                        <a
                          href={pixData.ticket_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition-colors duration-200"
                        >
                          <ExternalLink size={16} className="mr-2" />
                          Abrir no app do banco
                        </a>
                      </div>

                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                        <div className="flex items-center">
                          <Clock size={16} className="text-yellow-600 mr-2" />
                          <span className="text-sm text-yellow-800">
                            PIX válido por 30 minutos
                          </span>
                        </div>
                      </div>

                      {paymentStatus === 'pending' && (
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <div className="flex items-center">
                            <Clock size={16} className="text-blue-600 mr-2" />
                            <span className="text-sm text-blue-800">
                              Aguardando confirmação do pagamento...
                            </span>
                          </div>
                        </div>
                      )}

                      {paymentStatus === 'approved' && (
                        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                          <div className="flex items-center">
                            <CheckCircle size={16} className="text-green-600 mr-2" />
                            <span className="text-sm text-green-800">
                              Pagamento confirmado!
                            </span>
                          </div>
                        </div>
                      )}

                      {(paymentStatus === 'cancelled' || paymentStatus === 'rejected') && (
                        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                          <div className="flex items-center">
                            <XCircle size={16} className="text-red-600 mr-2" />
                            <span className="text-sm text-red-800">
                              Pagamento cancelado ou expirado
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
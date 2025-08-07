import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Configuração do Mercado Pago
const client = new MercadoPagoConfig({
  accessToken: process.env.MP_ACCESS_TOKEN || 'TEST-3568497776510542-073120-a3f5ba686c6c3857f76c6704cfd07db5-1463603432',
  options: { timeout: 5000 }
});

const payment = new Payment(client);

// Middlewares
app.use(cors({
  origin: 'http://localhost:5173', // URL do seu front-end Vite
  credentials: true
}));
app.use(express.json());

// Middleware para log de requisições
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Rota para processar pagamento com cartão
app.post('/process_payment', async (req, res) => {
  try {
    const { 
      token, 
      issuer_id, 
      payment_method_id, 
      transaction_amount, 
      installments, 
      payer, 
      description 
    } = req.body;

    console.log('🔄 Processando pagamento com cartão:', { 
      payment_method_id, 
      transaction_amount, 
      payer: payer.email,
      installments 
    });

    // Validar dados obrigatórios
    if (!token || !payment_method_id || !transaction_amount || !payer) {
      console.log('❌ Dados obrigatórios não fornecidos');
      return res.status(400).json({
        error: 'Dados obrigatórios não fornecidos',
        message: 'Token, método de pagamento, valor e dados do pagador são obrigatórios'
      });
    }

    const paymentData = {
      transaction_amount: Number(transaction_amount),
      token: token,
      description: description || 'Compra na Utilar - Formas de Silicone',
      installments: Number(installments),
      payment_method_id: payment_method_id,
      issuer_id: issuer_id ? Number(issuer_id) : undefined,
      payer: {
        email: payer.email,
        identification: {
          type: payer.identification?.type || 'CPF',
          number: payer.identification?.number || '11111111111',
        },
      },
      notification_url: `http://localhost:${PORT}/webhook`,
      external_reference: `ORDER_${Date.now()}`,
    };

    console.log('📤 Enviando dados para MP:', JSON.stringify(paymentData, null, 2));

    const result = await payment.create({ body: paymentData });

    console.log('✅ Pagamento criado:', { 
      id: result.id, 
      status: result.status,
      status_detail: result.status_detail 
    });

    res.status(201).json({
      id: result.id,
      status: result.status,
      status_detail: result.status_detail,
      external_reference: result.external_reference,
      payment_method_id: result.payment_method_id,
      payment_type_id: result.payment_type_id,
    });

  } catch (error) {
    console.error('❌ Erro ao processar pagamento com cartão:', error);
    
    // Tratar erros específicos do Mercado Pago
    if (error.cause && error.cause.length > 0) {
      const mpError = error.cause[0];
      console.error('❌ Erro específico do MP:', mpError);
      return res.status(400).json({
        error: 'Erro do Mercado Pago',
        message: mpError.description || 'Erro no processamento do pagamento',
        code: mpError.code
      });
    }
    
    res.status(500).json({ 
      error: 'Erro interno do servidor',
      message: error.message || 'Erro desconhecido'
    });
  }
});

// Rota para criar pagamento PIX
app.post('/create_pix_payment', async (req, res) => {
  try {
    const { amount, email, description, payer_info } = req.body;

    console.log('🔄 Criando pagamento PIX:', { amount, email, payer_info });

    // Validar dados obrigatórios
    if (!amount || !email) {
      console.log('❌ Dados obrigatórios não fornecidos para PIX');
      return res.status(400).json({
        error: 'Dados obrigatórios não fornecidos',
        message: 'Valor e email são obrigatórios'
      });
    }

    const paymentData = {
      transaction_amount: Number(amount),
      description: description || 'Compra na Utilar - Formas de Silicone',
      payment_method_id: 'pix',
      payer: {
        email: email,
        first_name: payer_info?.first_name || 'Cliente',
        last_name: payer_info?.last_name || 'Utilar',
        identification: {
          type: 'CPF',
          number: payer_info?.cpf?.replace(/\D/g, '') || '11111111111',
        },
      },
      notification_url: `http://localhost:${PORT}/webhook`,
      external_reference: `PIX_ORDER_${Date.now()}`,
    };

    console.log('📤 Enviando dados PIX para MP:', JSON.stringify(paymentData, null, 2));

    const result = await payment.create({ body: paymentData });

    console.log('✅ PIX criado:', { 
      id: result.id, 
      status: result.status,
      has_qr_data: !!result.point_of_interaction?.transaction_data
    });

    const pixData = result.point_of_interaction?.transaction_data;

    if (!pixData) {
      console.error('❌ Dados do PIX não foram gerados. Resposta completa:', JSON.stringify(result, null, 2));
      throw new Error('Dados do PIX não foram gerados pelo Mercado Pago');
    }

    res.status(201).json({
      id: result.id,
      status: result.status,
      qr_code_base64: pixData.qr_code_base64,
      qr_code: pixData.qr_code,
      ticket_url: pixData.ticket_url,
      external_reference: result.external_reference,
    });

  } catch (error) {
    console.error('❌ Erro ao criar pagamento PIX:', error);
    
    // Tratar erros específicos do Mercado Pago
    if (error.cause && error.cause.length > 0) {
      const mpError = error.cause[0];
      console.error('❌ Erro específico do MP (PIX):', mpError);
      return res.status(400).json({
        error: 'Erro do Mercado Pago',
        message: mpError.description || 'Erro na criação do PIX',
        code: mpError.code
      });
    }
    
    res.status(500).json({ 
      error: 'Erro interno do servidor',
      message: error.message || 'Erro desconhecido'
    });
  }
});

// Webhook para receber notificações do Mercado Pago
app.post('/webhook', async (req, res) => {
  try {
    const { type, data } = req.body;

    console.log('🔔 Webhook recebido:', { type, data });

    if (type === 'payment') {
      const paymentId = data.id;
      
      // Buscar informações do pagamento
      const paymentInfo = await payment.get({ id: paymentId });
      
      console.log('📊 Status do pagamento:', {
        id: paymentInfo.id,
        status: paymentInfo.status,
        external_reference: paymentInfo.external_reference
      });

      // Aqui você pode implementar a lógica para atualizar o status do pedido
      // Por exemplo: atualizar banco de dados, enviar email, etc.
      
      if (paymentInfo.status === 'approved') {
        console.log('✅ Pagamento aprovado!', paymentInfo.external_reference);
        // Implementar lógica de aprovação (enviar email, atualizar estoque, etc.)
      }
    }

    res.status(200).send('OK');
  } catch (error) {
    console.error('❌ Erro no webhook:', error);
    res.status(500).send('Error');
  }
});

// Rota para verificar status do pagamento
app.get('/payment_status/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    console.log('🔍 Verificando status do pagamento:', id);
    
    const paymentInfo = await payment.get({ id });
    
    console.log('📊 Status atual:', {
      id: paymentInfo.id,
      status: paymentInfo.status,
      status_detail: paymentInfo.status_detail
    });
    
    res.json({
      id: paymentInfo.id,
      status: paymentInfo.status,
      status_detail: paymentInfo.status_detail,
      external_reference: paymentInfo.external_reference,
      payment_method_id: paymentInfo.payment_method_id,
      payment_type_id: paymentInfo.payment_type_id,
    });
  } catch (error) {
    console.error('❌ Erro ao buscar status:', error);
    res.status(500).json({ 
      error: 'Erro ao verificar status',
      message: error.message 
    });
  }
});

// Rota de health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Rota para testar conexão com MP
app.get('/test-mp', async (req, res) => {
  try {
    console.log('🧪 Testando conexão com Mercado Pago...');
    
    // Criar um pagamento de teste simples
    const testPayment = {
      transaction_amount: 0.01,
      description: 'Teste de conexão',
      payment_method_id: 'pix',
      payer: {
        email: 'test@test.com',
        first_name: 'Test',
        last_name: 'User',
        identification: {
          type: 'CPF',
          number: '11111111111',
        },
      },
    };
    
    const result = await payment.create({ body: testPayment });
    
    console.log('✅ Conexão com MP funcionando. ID do teste:', result.id);
    
    res.json({
      status: 'success',
      message: 'Conexão com Mercado Pago funcionando',
      test_payment_id: result.id
    });
  } catch (error) {
    console.error('❌ Erro na conexão com MP:', error);
    res.status(500).json({
      status: 'error',
      message: 'Erro na conexão com Mercado Pago',
      error: error.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`\n🚀 Servidor Utilar rodando na porta ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🧪 Teste MP: http://localhost:${PORT}/test-mp`);
  console.log(`💳 Ambiente: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔑 MP Access Token: ${process.env.MP_ACCESS_TOKEN ? 'Configurado ✅' : 'Usando token padrão ⚠️'}`);
  console.log(`🌐 CORS habilitado para: http://localhost:5173`);
  console.log(`\n📝 Logs detalhados habilitados\n`);
});
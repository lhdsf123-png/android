import { useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import {
  Search,
  Lock,
  Plus,
  Minus,
  Trash2,
  Edit3,
  MessageCircle,
  Camera,
  CheckCircle2,
  Clock,
  Award,
  X,
  ShoppingCart,
  FileText,
  LogOut,
  KeyRound,
  Tag,
} from 'lucide-react';
import { supabase } from './supabaseClient';

interface Product {
  id: number | string;
  name: string;
  description: string;
  price: number | string;
  category: string;
  condition: string;
  compatible_model: string;
  image_url: string;
  in_stock: boolean;
}

interface CategoryItem {
  id: number | string;
  slug: string;
  label: string;
}

interface CartItem {
  product: Product;
  quantity: number;
}

const WHATSAPP_NUMBER = '5564992516779';
const STORE_PHONE_DISPLAY = '(64) 99251-6779';
const STORE_INSTAGRAM_DISPLAY = '@gn_assistenciatecnica';
const STORAGE_BUCKET = 'produtos';
const ADMIN_AUTH_ID = 'gn_thec_vendor';
const VENDOR_INVITE_KEY = 'GNTHEC-VENDEDOR-2026';
const SESSION_STORAGE_KEY = 'gn_thec_admin_unlocked';

const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'default-1', slug: 'acessorios-em-geral', label: 'Acessórios em Geral' },
  { id: 'default-2', slug: 'capinhas', label: 'Capinhas' },
  { id: 'default-3', slug: 'carregadores', label: 'Carregadores' },
  { id: 'default-4', slug: 'outros', label: 'Outros' },
];

function slugifyCategory(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function hashPassword(password: string): Promise<string> {
  const encoded = new TextEncoder().encode(password.trim());
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function compressImageToBase64(file: File, maxWidth = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('todos');
  const [selectedCondition, setSelectedCondition] = useState('Todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Pix');
  const [cartNotice, setCartNotice] = useState('');

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [authStep, setAuthStep] = useState<
    'loading' | 'key' | 'create_password' | 'login' | 'authenticated'
  >('loading');
  const [storedPasswordHash, setStoredPasswordHash] = useState<string | null>(null);
  const [inviteKeyInput, setInviteKeyInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [loginPasswordInput, setLoginPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryFeedback, setCategoryFeedback] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formCategory, setFormCategory] = useState('acessorios-em-geral');
  const [formCondition, setFormCondition] = useState('Novo');
  const [formModel, setFormModel] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formFeedback, setFormFeedback] = useState('');

  useEffect(() => {
    fetchStoreData();
  }, []);

  const fetchStoreData = async () => {
    setLoading(true);
    setDbError('');

    if (!supabase) {
      setDbError('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env ou na Vercel.');
      setProducts([]);
      setCategories(DEFAULT_CATEGORIES);
      setLoading(false);
      return;
    }

    try {
      const [productsRes, categoriesRes] = await Promise.all([
        supabase.from('products').select('*').order('id', { ascending: false }),
        supabase.from('categories').select('*').order('id', { ascending: true }),
      ]);

      if (productsRes.error) throw productsRes.error;
      setProducts(Array.isArray(productsRes.data) ? productsRes.data : []);

      if (!categoriesRes.error && Array.isArray(categoriesRes.data) && categoriesRes.data.length > 0) {
        setCategories(categoriesRes.data);
        setFormCategory((prev) =>
          categoriesRes.data.some((c) => c.slug === prev) ? prev : categoriesRes.data[0].slug
        );
      } else {
        setCategories(DEFAULT_CATEGORIES);
      }
    } catch (err) {
      console.error('Erro ao carregar dados do Supabase:', err);
      setDbError(
        err instanceof Error ? err.message : 'Erro ao conectar com o Supabase.'
      );
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const loadVendorAuthState = async () => {
    setAuthStep('loading');
    setAuthError('');
    setInviteKeyInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setLoginPasswordInput('');

    if (!supabase) {
      setAuthError('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para usar o acesso ADM.');
      setAuthStep('login');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('admin_auth')
        .select('password_hash')
        .eq('id', ADMIN_AUTH_ID)
        .maybeSingle();

      if (error) throw error;

      const hash = data?.password_hash || null;
      setStoredPasswordHash(hash);

      if (!hash) {
        setAuthStep('key');
        return;
      }

      const unlocked = sessionStorage.getItem(SESSION_STORAGE_KEY) === 'true';
      if (unlocked) {
        setAuthStep('authenticated');
      } else {
        setAuthStep('login');
      }
    } catch (err) {
      console.error('Erro ao consultar autenticação do vendedor:', err);
      setAuthError('Não foi possível verificar o status da senha no Supabase.');
      setAuthStep('login');
    }
  };

  const handleOpenAdminModal = () => {
    setFormFeedback('');
    setCategoryFeedback('');
    setShowAdminModal(true);
    loadVendorAuthState();
  };

  const handleValidateInviteKey = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (inviteKeyInput.trim() !== VENDOR_INVITE_KEY) {
      setAuthError('Chave de acesso inválida. Confira a chave enviada para o vendedor.');
      return;
    }

    setAuthStep('create_password');
  };

  const handleCreateVendorPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!supabase) {
      setAuthError('Supabase não configurado.');
      return;
    }

    if (newPasswordInput.trim().length < 4) {
      setAuthError('Escolha uma senha com pelo menos 4 caracteres.');
      return;
    }

    if (newPasswordInput !== confirmPasswordInput) {
      setAuthError('As senhas não conferem. Digite novamente.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const hash = await hashPassword(newPasswordInput);
      const { error } = await supabase.from('admin_auth').upsert({
        id: ADMIN_AUTH_ID,
        password_hash: hash,
        updated_at: new Date().toISOString(),
      });

      if (error) throw error;

      setStoredPasswordHash(hash);
      sessionStorage.setItem(SESSION_STORAGE_KEY, 'true');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setAuthStep('authenticated');
    } catch (err) {
      console.error('Erro ao salvar senha do vendedor:', err);
      setAuthError('Erro ao salvar a senha no banco. Verifique a tabela admin_auth.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!storedPasswordHash) {
      await loadVendorAuthState();
      return;
    }

    setAuthSubmitting(true);
    try {
      const enteredHash = await hashPassword(loginPasswordInput);
      if (enteredHash !== storedPasswordHash) {
        setAuthError('Senha incorreta.');
        return;
      }

      sessionStorage.setItem(SESSION_STORAGE_KEY, 'true');
      setLoginPasswordInput('');
      setAuthStep('authenticated');
    } catch (err) {
      console.error('Erro ao validar senha:', err);
      setAuthError('Erro ao validar a senha.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLockAdmin = () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setAuthStep(storedPasswordHash ? 'login' : 'key');
    setLoginPasswordInput('');
    setAuthError('');
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryFeedback('');

    const trimmedLabel = newCategoryName.trim();
    const slug = slugifyCategory(trimmedLabel);

    if (!trimmedLabel || !slug) {
      setCategoryFeedback('Digite um nome válido para a categoria.');
      return;
    }

    if (
      categories.some(
        (c) => c.slug === slug || c.label.toLowerCase() === trimmedLabel.toLowerCase()
      )
    ) {
      setCategoryFeedback('Essa categoria já existe.');
      return;
    }

    if (!supabase) {
      setCategoryFeedback('Configure o Supabase para salvar categorias.');
      return;
    }

    setSavingCategory(true);
    try {
      const { data, error } = await supabase
        .from('categories')
        .insert([{ slug, label: trimmedLabel }])
        .select()
        .single();

      if (error) throw error;

      const created: CategoryItem = data || { id: Date.now(), slug, label: trimmedLabel };
      setCategories((prev) => [...prev, created]);
      setFormCategory(created.slug);
      setNewCategoryName('');
      setCategoryFeedback(`Categoria "${created.label}" adicionada!`);
    } catch (err) {
      console.error('Erro ao adicionar categoria:', err);
      setCategoryFeedback(
        err instanceof Error ? err.message : 'Erro ao salvar categoria no Supabase.'
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (category: CategoryItem) => {
    setCategoryFeedback('');
    if (categories.length <= 1) {
      setCategoryFeedback('Mantenha pelo menos uma categoria cadastrada.');
      return;
    }

    if (!window.confirm(`Remover a categoria "${category.label}"?`)) return;

    if (!supabase) {
      setCategoryFeedback('Configure o Supabase para remover categorias.');
      return;
    }

    try {
      if (!String(category.id).startsWith('default-')) {
        const { error } = await supabase.from('categories').delete().eq('id', category.id);
        if (error) throw error;
      }

      const remaining = categories.filter((c) => c.slug !== category.slug);
      setCategories(remaining);

      if (selectedCategory === category.slug) {
        setSelectedCategory('todos');
      }
      if (formCategory === category.slug && remaining[0]) {
        setFormCategory(remaining[0].slug);
      }

      setCategoryFeedback(`Categoria "${category.label}" removida.`);
    } catch (err) {
      console.error('Erro ao remover categoria:', err);
      setCategoryFeedback(
        err instanceof Error ? err.message : 'Não foi possível remover a categoria.'
      );
    }
  };

  const uploadProductImage = async (file: File, fallbackUrl: string): Promise<string> => {
    const compressedBase64 = await compressImageToBase64(file);
    if (!supabase) return compressedBase64 || fallbackUrl;

    try {
      const ext =
        (file.name.split('.').pop() || 'jpg')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '') || 'jpg';
      const filePath = `gnthec/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, file, { upsert: false });

      if (uploadError) {
        return compressedBase64 || fallbackUrl;
      }

      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
      return data?.publicUrl || compressedBase64 || fallbackUrl;
    } catch {
      return compressedBase64 || fallbackUrl;
    }
  };

  const formatCurrency = (value: number | string) =>
    Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const openWhatsApp = (message: string) => {
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setCartNotice('');
    setShowCartDrawer(true);
  };

  const updateCartQuantity = (productId: number | string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId: number | string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const totalCartItems = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalCartValue = cart.reduce(
    (acc, item) => acc + Number(item.product.price) * item.quantity,
    0
  );

  const generateOrderPdf = (
    items: CartItem[],
    clientName: string,
    payment: string,
    totalValue: number
  ): string => {
    const doc = new jsPDF();
    const nowDate = new Date();
    const datePart = nowDate.toISOString().slice(0, 10).replace(/-/g, '');
    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `PED-${datePart}-${randomCode}`;
    const formattedDate = nowDate.toLocaleString('pt-BR');

    doc.setFillColor(7, 13, 28);
    doc.rect(0, 0, 210, 34, 'F');
    doc.setDrawColor(0, 198, 255);
    doc.setLineWidth(0.8);
    doc.line(0, 34, 210, 34);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('GN THEC', 14, 16);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(180, 225, 255);
    doc.text(`WhatsApp: ${STORE_PHONE_DISPLAY}  |  Instagram: ${STORE_INSTAGRAM_DISPLAY}`, 14, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 198, 255);
    doc.text(orderNumber, 196, 16, { align: 'right' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(226, 232, 240);
    doc.text(formattedDate, 196, 24, { align: 'right' });

    doc.setTextColor(30, 41, 59);
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, 42, 182, 22, 2, 2, 'F');

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Cliente:', 18, 50);
    doc.setFont('helvetica', 'normal');
    doc.text(clientName.trim() || 'Não informado', 36, 50);

    doc.setFont('helvetica', 'bold');
    doc.text('Pagamento:', 18, 58);
    doc.setFont('helvetica', 'normal');
    doc.text(payment, 42, 58);

    let y = 76;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('QTD', 14, y);
    doc.text('ITEM', 28, y);
    doc.text('SUBTOTAL', 196, y, { align: 'right' });

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, y + 3, 196, y + 3);
    y += 10;

    doc.setFont('helvetica', 'normal');
    items.forEach(({ product, quantity }) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }

      const subtotal = Number(product.price) * quantity;
      const itemLabel = `${product.name}${product.compatible_model ? ` (${product.compatible_model})` : ''}`;
      const wrappedName = doc.splitTextToSize(itemLabel, 130);

      doc.text(`${quantity}x`, 14, y);
      doc.text(wrappedName, 28, y);
      doc.text(formatCurrency(subtotal), 196, y, { align: 'right' });

      y += wrappedName.length * 5 + 4;
    });

    y += 4;
    doc.line(14, y, 196, y);
    y += 9;

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(2, 6, 23);
    doc.text('TOTAL DO PEDIDO', 14, y);
    doc.text(formatCurrency(totalValue), 196, y, { align: 'right' });

    y += 14;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Obrigado pela preferência! Envie esta nota no WhatsApp para confirmar seu pedido.', 14, y);

    doc.save(`${orderNumber.toLowerCase()}-gn-thec.pdf`);
    return orderNumber;
  };

  const handleSendOrderWhatsApp = () => {
    if (cart.length === 0) return;

    const orderNumber = generateOrderPdf(cart, customerName, paymentMethod, totalCartValue);

    const lines = cart.map(({ product, quantity }) => {
      const subtotal = Number(product.price) * quantity;
      return `• ${quantity}x ${product.name} (${formatCurrency(subtotal)})`;
    });

    const msg = [
      `Olá! Gostaria de fazer o pedido *${orderNumber}* na *GN THEC*:`,
      customerName.trim() ? `Cliente: ${customerName.trim()}` : '',
      `Pagamento: *${paymentMethod}*`,
      '',
      ...lines,
      '',
      `Total: *${formatCurrency(totalCartValue)}*`,
      '',
      '_(A nota do pedido foi gerada em PDF no meu aparelho para envio.)_',
    ]
      .filter(Boolean)
      .join('\n');

    setCartNotice(`Nota ${orderNumber} baixada em PDF! Abrindo o WhatsApp...`);
    openWhatsApp(msg);
  };

  const resetForm = () => {
    setEditingId(null);
    setFormName('');
    setFormDescription('');
    setFormPrice('');
    setFormCategory(categories[0]?.slug || 'acessorios-em-geral');
    setFormCondition('Novo');
    setFormModel('');
    setFormImageUrl('');
    setImageFile(null);
  };

  const handleEditClick = (product: Product) => {
    setEditingId(product.id);
    setFormName(product.name);
    setFormDescription(product.description || '');
    setFormPrice(String(product.price));
    setFormCategory(product.category || categories[0]?.slug || 'outros');
    setFormCondition(product.condition || 'Novo');
    setFormModel(product.compatible_model || '');
    setFormImageUrl(product.image_url || '');
    setImageFile(null);
    setFormFeedback('');
    setShowAdminModal(true);
    loadVendorAuthState();
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authStep !== 'authenticated') {
      setFormFeedback('Faça login no painel ADM para salvar produtos.');
      return;
    }
    if (!supabase) {
      setFormFeedback('Configure as variáveis do Supabase antes de salvar.');
      return;
    }
    if (!formName.trim() || !formPrice) return;

    setSavingProduct(true);
    setFormFeedback('');

    try {
      let finalImageUrl = formImageUrl.trim();
      if (imageFile) {
        finalImageUrl = await uploadProductImage(imageFile, finalImageUrl);
      }

      const payload = {
        name: formName.trim(),
        description: formDescription.trim(),
        price: parseFloat(formPrice.replace(',', '.')),
        category: formCategory,
        condition: formCondition,
        compatible_model: formModel.trim(),
        image_url: finalImageUrl,
      };

      if (editingId !== null) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('products')
          .insert([{ ...payload, in_stock: true }]);
        if (error) throw error;
      }

      resetForm();
      setFormFeedback('Produto salvo com sucesso no Supabase!');
      await fetchStoreData();
    } catch (err) {
      console.error('Erro ao salvar no Supabase:', err);
      setFormFeedback(
        err instanceof Error ? err.message : 'Não foi possível salvar o produto no Supabase.'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleStock = async (product: Product) => {
    if (!supabase) return;

    try {
      const { error } = await supabase
        .from('products')
        .update({ in_stock: !product.in_stock })
        .eq('id', product.id);
      if (error) throw error;
      await fetchStoreData();
    } catch (err) {
      console.error('Erro ao atualizar estoque:', err);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!supabase) return;
    if (!window.confirm(`Excluir "${product.name}"?`)) return;

    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', product.id);
      if (error) throw error;
      await fetchStoreData();
    } catch (err) {
      console.error('Erro ao excluir produto:', err);
    }
  };

  const filteredProducts = products.filter((product) => {
    const matchCategory = selectedCategory === 'todos' || product.category === selectedCategory;
    const matchCondition =
      selectedCondition === 'Todos' ||
      product.condition?.toLowerCase() === selectedCondition.toLowerCase();
    const query = searchTerm.toLowerCase();
    const matchSearch =
      product.name.toLowerCase().includes(query) ||
      (product.compatible_model || '').toLowerCase().includes(query) ||
      (product.description || '').toLowerCase().includes(query);

    return matchCategory && matchCondition && matchSearch;
  });

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: `linear-gradient(rgba(3, 6, 15, 0.68), rgba(3, 6, 15, 0.80)), url('/fundo-neon.jpeg')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        backgroundRepeat: 'no-repeat',
        backgroundColor: '#03060f',
      }}
    >
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          backgroundColor: 'rgba(5, 8, 20, 0.88)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(0, 140, 255, 0.3)',
        }}
      >
        <div
          style={{
            maxWidth: '1160px',
            margin: '0 auto',
            padding: '14px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                padding: '6px 12px',
                borderRadius: '10px',
                border: '1px solid var(--neon-cyan)',
                boxShadow: '0 0 14px rgba(0, 198, 255, 0.45)',
                fontWeight: 900,
                fontSize: '18px',
                letterSpacing: '1px',
              }}
            >
              <span style={{ color: '#e2e8f0' }}>GN</span>{' '}
              <span style={{ color: 'var(--neon-cyan)' }}>THEC</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => {
                setCartNotice('');
                setShowCartDrawer(true);
              }}
              style={{
                position: 'relative',
                background: 'rgba(11, 18, 36, 0.9)',
                border: '1px solid var(--neon-cyan)',
                color: '#fff',
                borderRadius: '999px',
                padding: '8px 14px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '13px',
                fontWeight: 700,
                boxShadow: '0 0 12px rgba(0, 198, 255, 0.28)',
              }}
            >
              <ShoppingCart size={16} color="#00c6ff" />
              Carrinho
              {totalCartItems > 0 && (
                <span
                  style={{
                    backgroundColor: 'var(--neon-cyan)',
                    color: '#03060f',
                    borderRadius: '999px',
                    padding: '1px 7px',
                    fontSize: '11px',
                    fontWeight: 900,
                  }}
                >
                  {totalCartItems}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                openWhatsApp('Olá! Vim pelo site da GN THEC e gostaria de fazer um orçamento.')
              }
              className="whatsapp-button"
              style={{ padding: '8px 14px', fontSize: '13px' }}
            >
              <MessageCircle size={16} />
              Orçamento
            </button>

            <button
              type="button"
              onClick={handleOpenAdminModal}
              title="Acesso ADM do Vendedor"
              style={{
                background: 'rgba(11, 18, 36, 0.9)',
                border: '1px solid rgba(0, 140, 255, 0.4)',
                color: 'var(--neon-cyan)',
                borderRadius: '999px',
                padding: '8px 12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              <Lock size={15} />
              ADM
            </button>
          </div>
        </div>
      </header>

      <section
        style={{
          maxWidth: '1160px',
          width: '100%',
          margin: '0 auto',
          padding: '44px 20px 24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '5px 14px',
            borderRadius: '999px',
            border: '1px solid rgba(0, 198, 255, 0.45)',
            backgroundColor: 'rgba(0, 123, 255, 0.12)',
            color: 'var(--neon-cyan)',
            fontSize: '12px',
            fontWeight: 700,
            letterSpacing: '1.5px',
            textTransform: 'uppercase',
            marginBottom: '16px',
          }}
        >
          Vitrine Oficial
        </div>

        <h1
          style={{
            fontSize: 'clamp(36px, 7vw, 62px)',
            fontWeight: 900,
            letterSpacing: '2px',
            lineHeight: 1.05,
            textShadow: '0 0 28px rgba(0, 149, 255, 0.6)',
            marginBottom: '10px',
          }}
        >
          <span style={{ color: '#f8fafc' }}>GN </span>
          <span style={{ color: 'var(--neon-cyan)' }}>THEC</span>
        </h1>

        <p
          style={{
            fontSize: '18px',
            color: '#cbd5e1',
            maxWidth: '580px',
            margin: '0 auto 24px',
          }}
        >
          Acessórios em geral, capinhas, carregadores e outros itens selecionados para você.
        </p>

        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <a href="#vitrine" className="neon-button" style={{ textDecoration: 'none' }}>
            Ver Produtos Disponíveis
          </a>
        </div>
      </section>

      <main
        id="vitrine"
        style={{
          maxWidth: '1160px',
          width: '100%',
          margin: '0 auto',
          padding: '16px 20px 60px',
          flex: 1,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            marginBottom: '26px',
          }}
        >
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search
                size={18}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--neon-cyan)',
                }}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar produto, modelo, capinha, carregador..."
                className="neon-input"
                style={{ paddingLeft: '38px' }}
              />
            </div>

            <select
              value={selectedCondition}
              onChange={(e) => setSelectedCondition(e.target.value)}
              className="neon-input"
              style={{ width: 'auto', minWidth: '150px', cursor: 'pointer' }}
            >
              <option value="Todos">Condição: Todas</option>
              <option value="Novo">Novo</option>
              <option value="Seminovo">Seminovo</option>
              <option value="Vitrine">Vitrine</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            <button
              type="button"
              onClick={() => setSelectedCategory('todos')}
              className={`neon-pill ${selectedCategory === 'todos' ? 'active' : ''}`}
            >
              Todos
            </button>
            {categories.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`neon-pill ${selectedCategory === cat.slug ? 'active' : ''}`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {dbError && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px 16px',
              borderRadius: '10px',
              border: '1px solid rgba(248, 113, 113, 0.5)',
              backgroundColor: 'rgba(127, 29, 29, 0.25)',
              color: '#fca5a5',
              fontSize: '13px',
            }}
          >
            {dbError}
          </div>
        )}

        {loading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px 0' }}>
            Carregando vitrine...
          </p>
        ) : filteredProducts.length === 0 ? (
          <div
            className="neon-card"
            style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)' }}
          >
            {products.length === 0
              ? 'Nenhum produto cadastrado ainda. Clique em ADM no topo para adicionar o primeiro!'
              : 'Nenhum produto encontrado com esses filtros.'}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '20px',
            }}
          >
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                className="neon-card"
                style={{
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  opacity: product.in_stock ? 1 : 0.65,
                }}
              >
                <div
                  onClick={() => setSelectedProduct(product)}
                  style={{
                    position: 'relative',
                    height: '220px',
                    backgroundColor: '#070b18',
                    cursor: 'pointer',
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src={
                      product.image_url ||
                      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80'
                    }
                    alt={product.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />

                  <span
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '10px',
                      backgroundColor: 'rgba(5, 8, 20, 0.85)',
                      border: '1px solid var(--neon-cyan)',
                      color: 'var(--neon-cyan)',
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '999px',
                    }}
                  >
                    {product.condition}
                  </span>

                  {!product.in_stock && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        backgroundColor: 'rgba(5, 8, 20, 0.78)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        letterSpacing: '2px',
                        color: '#f87171',
                        fontSize: '18px',
                      }}
                    >
                      VENDIDO
                    </div>
                  )}
                </div>

                <div
                  style={{
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div>
                    {product.compatible_model && (
                      <span style={{ fontSize: '12px', color: 'var(--neon-cyan)', fontWeight: 600 }}>
                        {product.compatible_model}
                      </span>
                    )}
                    <h3
                      onClick={() => setSelectedProduct(product)}
                      style={{
                        fontSize: '17px',
                        margin: '4px 0 6px',
                        cursor: 'pointer',
                      }}
                    >
                      {product.name}
                    </h3>
                    <p
                      style={{
                        fontSize: '13px',
                        color: 'var(--text-muted)',
                        lineHeight: 1.4,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {product.description}
                    </p>
                  </div>

                  <div>
                    <div
                      style={{
                        fontSize: '22px',
                        fontWeight: 900,
                        color: '#ffffff',
                        textShadow: '0 0 12px rgba(0, 198, 255, 0.45)',
                        marginBottom: '12px',
                      }}
                    >
                      {formatCurrency(product.price)}
                    </div>

                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={() => addToCart(product)}
                      className="neon-button"
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        opacity: product.in_stock ? 1 : 0.45,
                        cursor: product.in_stock ? 'pointer' : 'not-allowed',
                      }}
                    >
                      <ShoppingCart size={16} />
                      {product.in_stock ? 'Adicionar ao Carrinho' : 'Indisponível'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer
        style={{
          borderTop: '1px solid rgba(0, 140, 255, 0.3)',
          backgroundColor: 'rgba(3, 6, 15, 0.95)',
          padding: '28px 20px',
        }}
      >
        <div
          style={{
            maxWidth: '1160px',
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'flex',
              gap: '20px',
              flexWrap: 'wrap',
              justifyContent: 'center',
              fontSize: '13px',
              color: '#cbd5e1',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#00c6ff" /> Produtos Selecionados
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={16} color="#00c6ff" /> Atendimento Rápido
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Award size={16} color="#00c6ff" /> Garantia GN THEC
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '16px',
              alignItems: 'center',
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <a
              href="https://www.instagram.com/gn_assistenciatecnica/"
              target="_blank"
              rel="noreferrer"
              style={{
                color: '#e2e8f0',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '14px',
                fontWeight: 600,
              }}
            >
              <Camera size={18} color="#00c6ff" />
              {STORE_INSTAGRAM_DISPLAY}
            </a>
          </div>

          <p style={{ fontSize: '12px', color: 'var(--text-muted)', letterSpacing: '2px' }}>
            SEMPRE COM VOCÊ · GN THEC
          </p>
        </div>
      </footer>

      {showCartDrawer && (
        <div
          onClick={() => setShowCartDrawer(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(2, 5, 14, 0.85)',
            display: 'flex',
            justifyContent: 'flex-end',
            zIndex: 55,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neon-card"
            style={{
              width: '100%',
              maxWidth: '420px',
              height: '100%',
              borderRadius: 0,
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              overflowY: 'auto',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '16px',
                  paddingBottom: '12px',
                  borderBottom: '1px solid rgba(0, 140, 255, 0.3)',
                }}
              >
                <h2
                  style={{
                    fontSize: '19px',
                    color: 'var(--neon-cyan)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <ShoppingCart size={20} /> Seu Carrinho ({totalCartItems})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCartDrawer(false)}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>

              {cart.length === 0 ? (
                <p
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '14px',
                    textAlign: 'center',
                    padding: '40px 0',
                  }}
                >
                  Seu carrinho está vazio. Adicione produtos da vitrine para gerar a nota em PDF e enviar no WhatsApp.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {cart.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      style={{
                        padding: '12px',
                        borderRadius: '12px',
                        backgroundColor: '#080d1c',
                        border: '1px solid rgba(0, 140, 255, 0.25)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 700 }}>{product.name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            Unitário: {formatCurrency(product.price)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(product.id)}
                          title="Remover item"
                          style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(product.id, -1)}
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '6px',
                              border: '1px solid rgba(0, 140, 255, 0.45)',
                              background: 'transparent',
                              color: '#fff',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Minus size={14} />
                          </button>
                          <span
                            style={{
                              fontSize: '14px',
                              fontWeight: 700,
                              minWidth: '18px',
                              textAlign: 'center',
                            }}
                          >
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(product.id, 1)}
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '6px',
                              border: '1px solid rgba(0, 140, 255, 0.45)',
                              background: 'transparent',
                              color: '#fff',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Plus size={14} />
                          </button>
                        </div>

                        <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--neon-cyan)' }}>
                          {formatCurrency(Number(product.price) * quantity)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(cart.length > 0 || cartNotice) && (
              <div
                style={{
                  borderTop: '1px solid rgba(0, 140, 255, 0.3)',
                  paddingTop: '16px',
                  marginTop: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                {cart.length > 0 && (
                  <>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Seu nome (opcional, sai na nota)"
                      className="neon-input"
                    />

                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="neon-input"
                      style={{ cursor: 'pointer' }}
                    >
                      <option value="Pix">Forma de pagamento: Pix</option>
                      <option value="Dinheiro">Forma de pagamento: Dinheiro</option>
                      <option value="Cartão de Crédito">Forma de pagamento: Cartão de Crédito</option>
                      <option value="Cartão de Débito">Forma de pagamento: Cartão de Débito</option>
                    </select>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px', color: '#cbd5e1' }}>Total da Compra</span>
                      <span
                        style={{
                          fontSize: '22px',
                          fontWeight: 900,
                          color: '#fff',
                          textShadow: '0 0 12px rgba(0, 198, 255, 0.45)',
                        }}
                      >
                        {formatCurrency(totalCartValue)}
                      </span>
                    </div>
                  </>
                )}

                {cartNotice && (
                  <p style={{ fontSize: '12px', color: 'var(--neon-cyan)', lineHeight: 1.4 }}>
                    {cartNotice}
                  </p>
                )}

                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSendOrderWhatsApp}
                    className="whatsapp-button"
                    style={{ width: '100%' }}
                  >
                    <FileText size={18} />
                    Gerar PDF e Enviar no WhatsApp
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(2, 5, 14, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neon-card"
            style={{
              maxWidth: '480px',
              width: '100%',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                background: 'rgba(5, 8, 20, 0.8)',
                border: '1px solid var(--neon-cyan)',
                color: '#fff',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} />
            </button>

            <img
              src={selectedProduct.image_url}
              alt={selectedProduct.name}
              style={{ width: '100%', maxHeight: '320px', objectFit: 'cover' }}
            />

            <div style={{ padding: '20px' }}>
              <span style={{ fontSize: '12px', color: 'var(--neon-cyan)', fontWeight: 700 }}>
                {selectedProduct.condition}{' '}
                {selectedProduct.compatible_model ? `· ${selectedProduct.compatible_model}` : ''}
              </span>
              <h2 style={{ fontSize: '22px', margin: '6px 0 10px' }}>{selectedProduct.name}</h2>
              <p style={{ color: '#cbd5e1', fontSize: '14px', lineHeight: 1.5, marginBottom: '16px' }}>
                {selectedProduct.description}
              </p>
              <div style={{ fontSize: '26px', fontWeight: 900, marginBottom: '16px' }}>
                {formatCurrency(selectedProduct.price)}
              </div>
              <button
                type="button"
                disabled={!selectedProduct.in_stock}
                onClick={() => {
                  addToCart(selectedProduct);
                  setSelectedProduct(null);
                }}
                className="neon-button"
                style={{ width: '100%' }}
              >
                Adicionar ao Carrinho
              </button>
            </div>
          </div>
        </div>
      )}

      {showAdminModal && (
        <div
          onClick={() => setShowAdminModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(2, 5, 14, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 60,
            overflowY: 'auto',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neon-card"
            style={{
              maxWidth: '560px',
              width: '100%',
              padding: '24px',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '18px',
              }}
            >
              <h2 style={{ fontSize: '20px', color: 'var(--neon-cyan)' }}>
                Acesso ADM · GN THEC
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {authStep === 'authenticated' && (
                  <button
                    type="button"
                    onClick={handleLockAdmin}
                    title="Bloquear painel"
                    style={{
                      background: 'rgba(15, 23, 42, 0.9)',
                      border: '1px solid rgba(248, 113, 113, 0.45)',
                      color: '#fca5a5',
                      borderRadius: '8px',
                      padding: '5px 10px',
                      cursor: 'pointer',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <LogOut size={14} /> Sair
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAdminModal(false)}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {authStep === 'loading' && (
              <p style={{ color: 'var(--text-muted)', fontSize: '14px', padding: '20px 0' }}>
                Verificando acesso do vendedor...
              </p>
            )}

            {authStep === 'key' && (
              <form
                onSubmit={handleValidateInviteKey}
                style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#e2e8f0' }}>
                  <KeyRound size={18} color="#00c6ff" />
                  <span style={{ fontSize: '15px', fontWeight: 700 }}>
                    Ativação do Vendedor
                  </span>
                </div>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Digite a chave de acesso exclusiva do vendedor para liberar a criação da sua senha pessoal.
                </p>

                <input
                  type="text"
                  value={inviteKeyInput}
                  onChange={(e) => setInviteKeyInput(e.target.value)}
                  placeholder="Chave de acesso do vendedor"
                  required
                  className="neon-input"
                />

                {authError && (
                  <p style={{ color: '#f87171', fontSize: '13px' }}>{authError}</p>
                )}

                <button type="submit" className="neon-button" style={{ width: '100%' }}>
                  Validar Chave
                </button>
              </form>
            )}

            {authStep === 'create_password' && (
              <form
                onSubmit={handleCreateVendorPassword}
                style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
              >
                <h3 style={{ fontSize: '16px', color: '#e2e8f0' }}>
                  Crie Sua Senha de Acesso ADM
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Chave validada! Agora defina a senha que você usará toda vez que acessar a aba ADM.
                </p>

                <input
                  type="password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Nova senha (mín. 4 caracteres)"
                  required
                  className="neon-input"
                />

                <input
                  type="password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Confirme a senha"
                  required
                  className="neon-input"
                />

                {authError && (
                  <p style={{ color: '#f87171', fontSize: '13px' }}>{authError}</p>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="neon-button"
                  style={{ width: '100%' }}
                >
                  {authSubmitting ? 'Salvando senha...' : 'Salvar Senha e Entrar'}
                </button>
              </form>
            )}

            {authStep === 'login' && (
              <form
                onSubmit={handleLoginWithPassword}
                style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
              >
                <h3 style={{ fontSize: '16px', color: '#e2e8f0' }}>
                  Digite Sua Senha ADM
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Esta área é restrita ao vendedor. Informe a senha cadastrada para continuar.
                </p>

                <input
                  type="password"
                  value={loginPasswordInput}
                  onChange={(e) => setLoginPasswordInput(e.target.value)}
                  placeholder="Sua senha ADM"
                  required
                  className="neon-input"
                />

                {authError && (
                  <p style={{ color: '#f87171', fontSize: '13px' }}>{authError}</p>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="neon-button"
                  style={{ width: '100%' }}
                >
                  {authSubmitting ? 'Entrando...' : 'Entrar na Aba ADM'}
                </button>
              </form>
            )}

            {authStep === 'authenticated' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <form
                  onSubmit={handleSaveProduct}
                  style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <h3 style={{ fontSize: '15px', color: '#e2e8f0' }}>
                    {editingId ? 'Editar Produto' : 'Cadastrar Novo Produto'}
                  </h3>

                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Nome do produto (ex: Capinha MagSafe iPhone 15)"
                    required
                    className="neon-input"
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <input
                      type="number"
                      step="0.01"
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      placeholder="Preço (ex: 49.90)"
                      required
                      className="neon-input"
                    />
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="neon-input"
                    >
                      {categories.map((cat) => (
                        <option key={cat.slug} value={cat.slug}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <select
                      value={formCondition}
                      onChange={(e) => setFormCondition(e.target.value)}
                      className="neon-input"
                    >
                      <option value="Novo">Novo</option>
                      <option value="Seminovo">Seminovo</option>
                      <option value="Vitrine">Vitrine</option>
                    </select>
                    <input
                      type="text"
                      value={formModel}
                      onChange={(e) => setFormModel(e.target.value)}
                      placeholder="Modelo compatível (opcional)"
                      className="neon-input"
                    />
                  </div>

                  <textarea
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Descrição (detalhes, cor, compatibilidade...)"
                    rows={2}
                    className="neon-input"
                  />

                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        marginBottom: '6px',
                      }}
                    >
                      Foto do produto (upload direto ou cole URL abaixo):
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                      style={{ color: '#cbd5e1', fontSize: '13px', marginBottom: '8px' }}
                    />
                    <input
                      type="text"
                      value={formImageUrl}
                      onChange={(e) => setFormImageUrl(e.target.value)}
                      placeholder="Ou cole o link da imagem (https://...)"
                      className="neon-input"
                    />
                  </div>

                  {formFeedback && (
                    <p
                      style={{
                        color: formFeedback.includes('sucesso') ? 'var(--neon-cyan)' : '#f87171',
                        fontSize: '13px',
                      }}
                    >
                      {formFeedback}
                    </p>
                  )}

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="submit" disabled={savingProduct} className="neon-button" style={{ flex: 1 }}>
                      <Plus size={16} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                      {savingProduct ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Publicar Produto'}
                    </button>
                    {editingId && (
                      <button
                        type="button"
                        onClick={() => {
                          resetForm();
                          setFormFeedback('');
                        }}
                        className="neon-pill"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>

                <div style={{ borderTop: '1px solid rgba(0, 140, 255, 0.25)', paddingTop: '16px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      marginBottom: '10px',
                    }}
                  >
                    <Tag size={15} color="#00c6ff" />
                    <span style={{ fontSize: '14px', fontWeight: 700 }}>
                      Gerenciar Categorias
                    </span>
                  </div>

                  <form
                    onSubmit={handleAddCategory}
                    style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}
                  >
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Nova categoria (ex: Películas, Fones)"
                      className="neon-input"
                      style={{ flex: 1 }}
                    />
                    <button
                      type="submit"
                      disabled={savingCategory}
                      className="neon-button"
                      style={{ padding: '8px 14px', whiteSpace: 'nowrap' }}
                    >
                      {savingCategory ? 'Adicionando...' : 'Adicionar'}
                    </button>
                  </form>

                  {categoryFeedback && (
                    <p
                      style={{
                        color: categoryFeedback.includes('adicionada') || categoryFeedback.includes('removida')
                          ? 'var(--neon-cyan)'
                          : '#f87171',
                        fontSize: '12px',
                        marginBottom: '10px',
                      }}
                    >
                      {categoryFeedback}
                    </p>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {categories.map((cat) => (
                      <div
                        key={cat.slug}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 10px',
                          borderRadius: '999px',
                          backgroundColor: '#080d1c',
                          border: '1px solid rgba(0, 140, 255, 0.35)',
                          fontSize: '12px',
                          color: '#e2e8f0',
                        }}
                      >
                        <span>{cat.label}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          title={`Remover ${cat.label}`}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#f87171',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            padding: 0,
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid rgba(0, 140, 255, 0.25)', paddingTop: '16px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                    }}
                  >
                    <span style={{ fontSize: '14px', fontWeight: 700 }}>Produtos Cadastrados</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {products.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          borderRadius: '10px',
                          backgroundColor: '#080d1c',
                          border: '1px solid rgba(0, 140, 255, 0.2)',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 600 }}>{item.name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--neon-cyan)' }}>
                            {formatCurrency(item.price)} · {item.in_stock ? 'Em estoque' : 'Vendido'}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => handleToggleStock(item)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1px solid rgba(0, 140, 255, 0.35)',
                              background: 'transparent',
                              color: 'var(--neon-cyan)',
                              cursor: 'pointer',
                              fontSize: '11px',
                            }}
                          >
                            {item.in_stock ? 'Vendido' : 'Reativar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditClick(item)}
                            title="Editar"
                            style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer' }}
                          >
                            <Edit3 size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(item)}
                            title="Excluir"
                            style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

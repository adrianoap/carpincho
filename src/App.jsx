import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { 
  MessageSquare, 
  Brain, 
  BookOpen, 
  Settings as SettingsIcon,
  Wifi,
  WifiOff,
  Send,
  Loader2,
  Check,
  Plus,
  Search
} from 'lucide-react'

// Initialize Gemini Client
const geminiApiKey = import.meta.env.VITE_GEMINI_API_KEY
const genAI = geminiApiKey ? new GoogleGenerativeAI(geminiApiKey) : null

export default function App() {
  const [activeTab, setActiveTab] = useState('desafio')
  const [dbConnected, setDbConnected] = useState(null)
  const [vaultCount, setVaultCount] = useState(0)

  // Fetch count of words in vault
  const fetchVaultCount = async () => {
    try {
      const { count, error } = await supabase
        .from('words')
        .select('*', { count: 'exact', head: true })
      if (error) throw error
      setVaultCount(count || 0)
    } catch (err) {
      console.error("Error fetching word count:", err)
    }
  }

  // Test the Supabase connection on load
  useEffect(() => {
    async function testConnection() {
      try {
        const { error } = await supabase.from('words').select('id').limit(1)
        if (error) throw error
        setDbConnected(true)
        fetchVaultCount()
      } catch (err) {
        console.error("Supabase connection error:", err)
        setDbConnected(false)
      }
    }
    testConnection()
  }, [])

  return (
    <div className="min-h-screen bg-background text-gray-200 flex flex-col justify-between max-w-md mx-auto border-x border-card-border">
      
      {/* Top Header & Connection Status */}
      <header className="p-4 border-b border-card-border bg-black/80 sticky top-0 backdrop-blur-md z-10 flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">Carpincho</h1>
          <p className="text-xs text-gray-400">Spanish Mastery (C1 → C2)</p>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          {dbConnected === null && (
            <span className="text-gray-500 animate-pulse">Conectando...</span>
          )}
          {dbConnected === true && (
            <span className="text-accent-green flex items-center gap-1">
              <Wifi size={14} /> Online
            </span>
          )}
          {dbConnected === false && (
            <span className="text-red-500 flex items-center gap-1">
              <WifiOff size={14} /> Offline
            </span>
          )}
        </div>
      </header>

      {/* Main App Window */}
      <main className="flex-1 p-4 pb-24 overflow-y-auto">
        {activeTab === 'desafio' && <DesafioPanel onWordSaved={fetchVaultCount} />}
        {activeTab === 'repaso' && <RepasoPanel />}
        {activeTab === 'baul' && <BaulPanel count={vaultCount} onUpdate={fetchVaultCount} />}
        {activeTab === 'ajustes' && <AjustesPanel dbStatus={dbConnected} />}
      </main>

      {/* Bottom Navigation Menu */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-black border-t border-card-border py-2 px-6 flex justify-between items-center z-20">
        <button 
          onClick={() => setActiveTab('desafio')}
          className={`flex flex-col items-center gap-1 flex-1 transition-colors ${activeTab === 'desafio' ? 'text-accent-purple font-medium' : 'text-gray-500'}`}
        >
          <MessageSquare size={22} />
          <span className="text-[10px]">El Desafío</span>
        </button>

        <button 
          onClick={() => setActiveTab('repaso')}
          className={`flex flex-col items-center gap-1 flex-1 transition-colors ${activeTab === 'repaso' ? 'text-accent-amber font-medium' : 'text-gray-500'}`}
        >
          <Brain size={22} />
          <span className="text-[10px]">El Repaso</span>
        </button>

        <button 
          onClick={() => setActiveTab('baul')}
          className={`flex flex-col items-center gap-1 flex-1 transition-colors ${activeTab === 'baul' ? 'text-accent-green font-medium' : 'text-gray-500'}`}
        >
          <BookOpen size={22} />
          <span className="text-[10px]">El Baúl ({vaultCount})</span>
        </button>

        <button 
          onClick={() => setActiveTab('ajustes')}
          className={`flex flex-col items-center gap-1 flex-1 transition-colors ${activeTab === 'ajustes' ? 'text-accent-blue font-medium' : 'text-gray-500'}`}
        >
          <SettingsIcon size={22} />
          <span className="text-[10px]">Ajustes</span>
        </button>
      </nav>

    </div>
  )
}

/* ==========================================
   DYNAMIC CHALLENGE / DESAFÍO PANEL
   ========================================== */

function DesafioPanel({ onWordSaved }) {
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [chatSession, setChatSession] = useState(null)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [turnCount, setTurnCount] = useState(0)
  const [report, setReport] = useState(null)
  const [savedWordsStatus, setSavedWordsStatus] = useState({})

  const [dynamicTopics, setDynamicTopics] = useState([])
  const [isLoadingDynamics, setIsLoadingDynamics] = useState(false)

  const staticCategories = {
    el_atico: {
      title: 'El Ático',
      desc: 'Gay/Queer Colombian slang',
      color: 'border-accent-purple/20 text-accent-purple bg-accent-purple/5',
      accentColor: 'text-accent-purple',
      systemPrompt: `Act as a friendly, local gay/queer person from Medellín or Bogotá. Speak in high-level casual Colombian Spanish, heavily utilizing local queer/gay slang naturally (e.g., marica, pluma, lora, visajoso, etc.). 
      Your task: Engage in a casual bar or club conversation. Keep each response under 3 sentences. 
      Important constraint: The user is a native Portuguese speaker with English as their L2. Politely notice and adapt to their level. Do not explicitly correct them mid-chat unless it's a glaring 'Portuñol' slip (like mixing gender or wrong prepositions).`
    },
    la_cantina: {
      title: 'La Cantina',
      desc: 'Bars, nightlife, and social casual talk',
      color: 'border-accent-amber/20 text-accent-amber bg-accent-amber/5',
      accentColor: 'text-accent-amber',
      systemPrompt: `Act as a local Colombian companion having a night out at a local 'fonda' or bar in Colombia. Speak in natural, casual Colombian Spanish with authentic local slang (e.g., parchar, polas, guaro, desparche, estar de afán). 
      Keep responses under 3 sentences, energetic, and highly engaging.
      Pay attention to 'Portuñol' mistakes (e.g., user saying 'gostar de', 'na rua', 'mas' instead of 'pero', or incorrect gender matching) and note them down for the final report.`
    },
    la_oficina: {
      title: 'La Oficina',
      desc: 'IT Spanglish, tech jargon & projects',
      color: 'border-accent-green/20 text-accent-green bg-accent-green/5',
      accentColor: 'text-accent-green',
      systemPrompt: `Act as a cool, professional Colombian tech lead or developer. Speak in standard fluent Spanish mixed naturally with IT Spanglish/jargon (e.g., deployar, pushear, hacer merge, el pipeline, debuguear, el PR). 
      Keep responses under 3 sentences, discussing project delivery, bugs, or high-pressure timelines.
      Notice any Portuguese syntax structure leaks and keep them in mind.`
    },
    la_tertulia: {
      title: 'La Tertulia',
      desc: 'Philosophy, deep politics & debating',
      color: 'border-accent-blue/20 text-accent-blue bg-accent-blue/5',
      accentColor: 'text-accent-blue',
      systemPrompt: `Act as a highly articulate, intellectual Colombian discussing deep political philosophies, existentialism, or cultural ethics. Use elegant, structured, yet natural Spanish.
      Keep responses engaging, posing analytical questions. Limit responses to 3 sentences.
      Focus on identifying high-level stylistic grammatical nuances or subjunctive verb slips that stand in the way of absolute C2 mastery.`
    }
  }

  const generateDynamicScenarios = async () => {
    if (!genAI) return
    setIsLoadingDynamics(true)
    try {
      const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
      
      const prompt = `Genera exactamente 3 escenarios de juego de rol de conversación informales (para chats de 5 turnos) en español.
      Están diseñados para un hablante nativo de portugués (con inglés fluido L2) con un nivel avanzado C1 en español.
      
      Los temas deben ser altamente variados, realistas y divertidos, incluyendo tópicos específicos de:
      - Asuntos cotidianos del hogar o mudanzas (e.g., lidiar con un casero o plomero).
      - Viajes (e.g., reclamar equipaje perdido, pedir consejos a un local).
      - Tecnología/IT (e.g., discutir un despliegue fallido).
      - Política, filosofía existencialista o debates informales en un café.
      - Jerga de bar, fiestas o cultura queer/gay local en Colombia.

      Cada escenario debe colocar al usuario en una situación social de alta exigencia pero con registro informal.
      
      Devuelve ÚNICAMENTE un objeto JSON estricto con este formato exacto, sin markdown ni explicaciones adicionales:
      {
        "topics": [
          {
            "id": "dyn_topic_1",
            "title": "Nombre Corto y Llamativo del Escenario",
            "desc": "Descripción de 1 frase del papel y tu objetivo de conversación.",
            "systemPrompt": "Instrucciones detalladas de juego de rol para la IA. Actúa de manera natural y espontánea en este papel, manteniendo respuestas de máximo 3 frases y evaluando de forma sutil deslices de Portuñol del usuario para corregir al final.",
            "colorKey": "purple" // Elige estrictamente entre: 'purple', 'amber', 'green', 'blue'
          }
        ]
      }`

      const result = await model.generateContent(prompt)
      const text = result.response.text()

      let cleanText = text.trim()
      if (cleanText.includes('```json')) {
        cleanText = cleanText.split('```json')[1].split('```')[0].trim()
      } else if (cleanText.includes('```')) {
        cleanText = cleanText.split('```')[1].split('```')[0].trim()
      }

      const parsed = JSON.parse(cleanText)
      if (parsed.topics) {
        setDynamicTopics(parsed.topics)
      }
    } catch (e) {
      console.error("Failed to generate dynamic scenarios:", e)
    } finally {
      setIsLoadingDynamics(false)
    }
  }

  useEffect(() => {
    generateDynamicScenarios()
  }, [])

  const startChallenge = async (catKey, isDynamic = false) => {
    if (!genAI) {
      alert("Missing Gemini API Key. Please add VITE_GEMINI_API_KEY to your .env file.")
      return
    }
    setIsLoading(true)
    setSelectedCategory(catKey)
    setMessages([])
    setTurnCount(0)
    setReport(null)
    setSavedWordsStatus({})

    try {
      const activePrompt = isDynamic 
        ? dynamicTopics.find(t => t.id === catKey)?.systemPrompt 
        : staticCategories[catKey]?.systemPrompt

      const model = genAI.getGenerativeModel({ 
        model: "gemini-3.1-flash-lite",
        systemInstruction: activePrompt
      })
      
      const chat = model.startChat({
        generationConfig: { maxOutputTokens: 1000 }
      })

      const result = await chat.sendMessage(
        "Hola, preséntate brevemente en tu papel según tu contexto e inicia nuestra conversación con una pregunta activa."
      )
      const text = result.response.text()

      setChatSession(chat)
      setMessages([{ role: 'model', text }])
    } catch (err) {
      console.error("Gemini failed to start:", err)
      alert("Failed to connect to Gemini. Check your API key or console.")
      setSelectedCategory(null)
    } finally {
      setIsLoading(false)
    }
  }

  const sendMessage = async () => {
    if (!inputText.trim() || isLoading || !chatSession) return
    const userMsg = inputText.trim()
    setInputText('')
    setIsLoading(true)

    const updatedMessages = [...messages, { role: 'user', text: userMsg }]
    setMessages(updatedMessages)
    setTurnCount((prev) => prev + 1)

    try {
      const nextTurn = turnCount + 1
      if (nextTurn >= 5) {
        const reportPrompt = `This is my 5th and final turn. Respond to my previous statement naturally in register. 
        Then, immediately append a strict, copy-pasteable JSON string containing a summary report of this entire chat. 
        Format the JSON EXACTLY like this (do not use markdown wrapping for the JSON, just print it directly):
        ###REPORT###
        {
          "grammar_corrections": [
            {"original": "mistake made", "corrected": "correct Spanish", "explanation": "Brief explanation in Spanish targeting Portuguese native background"}
          ],
          "vocabulary_learned": [
            {"word": "slang or word/expression", "portuguese": "translation", "english": "translation", "warning": "portuñol trap warning if applicable, or usage note", "example": "Spanish example sentence"}
          ]
        }
        ###END_REPORT###`
        
        const result = await chatSession.sendMessage(userMsg + "\n\n" + reportPrompt)
        const fullResponse = result.response.text()

        const reportParts = fullResponse.split('###REPORT###')
        const chatResponseText = reportParts[0].trim()
        
        setMessages([...updatedMessages, { role: 'model', text: chatResponseText }])

        if (reportParts[1]) {
          const jsonString = reportParts[1].split('###END_REPORT###')[0].trim()
          try {
            const parsedReport = JSON.parse(jsonString)
            setReport(parsedReport)
            
            await supabase.from('daily_logs').insert({
              category_played: selectedCategory.includes('dyn_') ? 'general' : selectedCategory,
              grammar_mistakes_count: parsedReport.grammar_corrections?.length || 0,
              corrections_summary: JSON.stringify(parsedReport.grammar_corrections)
            })
          } catch (e) {
            console.error("Failed to parse Gemini report JSON:", e, jsonString)
          }
        }
      } else {
        const result = await chatSession.sendMessage(userMsg)
        const text = result.response.text()
        setMessages([...updatedMessages, { role: 'model', text }])
      }
    } catch (err) {
      console.error("Chat error:", err)
    } finally {
      setIsLoading(false)
    }
  }

  const saveWordToVault = async (vocab, index) => {
    try {
      const { data: insertedRows, error: wordErr } = await supabase
        .from('words')
        .insert({
          spanish_word: vocab.word,
          portuguese_translation: vocab.portuguese,
          english_translation: vocab.english,
          category: selectedCategory.includes('dyn_') ? 'general' : selectedCategory,
          portunol_warning: vocab.warning || null,
          example_sentence: vocab.example || null
        })
        .select() 

      if (wordErr) throw wordErr

      if (insertedRows && insertedRows.length > 0) {
        const newWord = insertedRows[0]
        await supabase.from('word_reviews').insert({
          word_id: newWord.id,
          next_review_date: newTimeInDays(1)
        })
      }

      setSavedWordsStatus(prev => ({ ...prev, [index]: 'saved' }))
      onWordSaved()
    } catch (err) {
      console.error("Error saving word to vault:", err)
      setSavedWordsStatus(prev => ({ ...prev, [index]: 'error' }))
    }
  }

  const newTimeInDays = (days) => {
    const date = new Date()
    date.setDate(date.getDate() + days)
    return date.toISOString()
  }

  const colorStyles = {
    purple: { border: 'border-accent-purple/20 text-accent-purple bg-accent-purple/5', accent: 'text-accent-purple' },
    amber: { border: 'border-accent-amber/20 text-accent-amber bg-accent-amber/5', accent: 'text-accent-amber' },
    green: { border: 'border-accent-green/20 text-accent-green bg-accent-green/5', accent: 'text-accent-green' },
    blue: { border: 'border-accent-blue/20 text-accent-blue bg-accent-blue/5', accent: 'text-accent-blue' }
  }

  const getDynamicColorStyles = (key) => {
    return colorStyles[key] || colorStyles.purple
  }

  if (selectedCategory) {
    const isDyn = selectedCategory.includes('dyn_')
    const activeTitle = isDyn 
      ? dynamicTopics.find(t => t.id === selectedCategory)?.title 
      : staticCategories[selectedCategory]?.title
    const activeColor = isDyn
      ? getDynamicColorStyles(dynamicTopics.find(t => t.id === selectedCategory)?.colorKey).accent
      : staticCategories[selectedCategory]?.accentColor

    return (
      <div className="flex flex-col h-[75vh] justify-between">
        {/* Chat Header */}
        <div className="border-b border-card-border pb-3 mb-3 flex justify-between items-center">
          <div>
            <h3 className={`font-bold ${activeColor}`}>{activeTitle}</h3>
            <p className="text-[10px] text-gray-500">Turno: {turnCount} / 5</p>
          </div>
          <button 
            onClick={() => setSelectedCategory(null)}
            className="text-xs text-gray-400 border border-card-border px-2 py-1 rounded hover:text-white"
          >
            Abandonar
          </button>
        </div>

        {/* Message Logs */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-sm">
          {messages.map((msg, idx) => (
            <div 
              key={idx} 
              className={`p-3 rounded-lg max-w-[85%] ${
                msg.role === 'user' 
                  ? 'bg-card border border-card-border ml-auto text-white' 
                  : 'bg-black/30 border border-card-border mr-auto text-gray-300'
              }`}
            >
              <p className="leading-relaxed">{msg.text}</p>
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Loader2 size={14} className="animate-spin" />
              <span>Pensando...</span>
            </div>
          )}

          {/* Report Display */}
          {report && (
            <div className="mt-6 p-4 bg-card border border-accent-green/30 rounded-lg space-y-4 text-xs animate-fadeIn">
              <h4 className="text-sm font-bold text-white flex items-center gap-1">
                🏆 ¡Desafío Completado! Reporte Diario
              </h4>
              
              <div className="space-y-2">
                <span className="font-semibold text-accent-amber block">Correcciones Gramaticales:</span>
                {report.grammar_corrections?.length === 0 ? (
                  <p className="text-gray-500">¡Ningún error gramatical detectado! Excelente dominio.</p>
                ) : (
                  report.grammar_corrections?.map((err, i) => (
                    <div key={i} className="p-2.5 bg-black/50 rounded border border-card-border space-y-1">
                      <p className="text-red-400">❌ "{err.original}"</p>
                      <p className="text-accent-green">✓ "{err.corrected}"</p>
                      <p className="text-gray-400 text-[10px]">{err.explanation}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-card-border">
                <span className="font-semibold text-accent-purple block">Vocabulario Extraído:</span>
                {report.vocabulary_learned?.length === 0 ? (
                  <p className="text-gray-500">No se extrajeron expresiones nuevas hoy.</p>
                ) : (
                  report.vocabulary_learned?.map((vocab, i) => (
                    <div key={i} className="p-2.5 bg-black/50 rounded border border-card-border flex justify-between items-start gap-2">
                      <div className="space-y-1 flex-1">
                        <p className="font-bold text-white text-sm">{vocab.word}</p>
                        <p className="text-[10px] text-gray-400">
                          Pt: <span className="italic">{vocab.portuguese}</span> | En: <span className="italic">{vocab.english}</span>
                        </p>
                        {vocab.warning && (
                          <p className="text-accent-amber text-[9px]">⚠️ {vocab.warning}</p>
                        )}
                        {vocab.example && (
                          <p className="text-gray-500 text-[10px] italic">"{vocab.example}"</p>
                        )}
                      </div>
                      <button 
                        onClick={() => saveWordToVault(vocab, i)}
                        disabled={savedWordsStatus[i] === 'saved'}
                        className={`p-1.5 rounded border transition-all ${
                          savedWordsStatus[i] === 'saved' 
                            ? 'border-accent-green/30 text-accent-green bg-accent-green/5' 
                            : 'border-card-border text-gray-300 hover:text-white'
                        }`}
                      >
                        {savedWordsStatus[i] === 'saved' ? <Check size={14} /> : <Plus size={14} />}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Input Bar */}
        {turnCount < 5 ? (
          <div className="flex gap-2 items-center pt-3 border-t border-card-border bg-background">
            <input 
              type="text" 
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="Escribe en español..."
              disabled={isLoading}
              className="flex-1 bg-card border border-card-border rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-accent-purple text-white"
            />
            <button 
              onClick={sendMessage}
              disabled={isLoading || !inputText.trim()}
              className="p-2 bg-card border border-card-border hover:border-accent-purple text-gray-300 hover:text-white rounded-lg transition-colors"
            >
              <Send size={18} />
            </button>
          </div>
        ) : (
          <div className="pt-3 border-t border-card-border text-center">
            <button 
              onClick={() => setSelectedCategory(null)}
              className="w-full py-2.5 bg-card border border-card-border rounded-lg text-sm text-gray-300 hover:text-white transition-all font-semibold"
            >
              Volver a Desafíos
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6 text-xs">
      
      {/* 1. STATIC PILLARS SECTION */}
      <div className="space-y-3">
        <div className="p-4 bg-card border border-card-border rounded-lg">
          <h2 className="text-sm font-bold text-white mb-1">Temas Clásicos</h2>
          <p className="text-gray-400 text-[10px]">Tus cuatro escenarios principales de práctica diaria.</p>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {Object.keys(staticCategories).map((key) => {
            const cat = staticCategories[key]
            return (
              <button 
                key={key} 
                onClick={() => startChallenge(key, false)}
                className={`w-full text-left p-3.5 bg-card border rounded-lg transition-all flex flex-col justify-between ${cat.color}`}
              >
                <span className="font-bold text-sm">{cat.title}</span>
                <span className="text-[10px] text-gray-400 mt-1">{cat.desc}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. DYNAMIC AI CHALLENGES SECTION */}
      <div className="space-y-3 pt-2 border-t border-card-border/50">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-sm font-bold text-white">Retos del Día (IA)</h2>
            <p className="text-gray-400 text-[10px]">Escenarios dinámicos generados por Gemini para hoy.</p>
          </div>
          <button 
            onClick={generateDynamicScenarios}
            disabled={isLoadingDynamics}
            className="px-2.5 py-1.5 bg-card border border-card-border hover:border-accent-green rounded-md text-[10px] font-semibold text-gray-300 hover:text-white transition-all disabled:opacity-50"
          >
            {isLoadingDynamics ? 'Generando...' : 'Regenerar'}
          </button>
        </div>

        {isLoadingDynamics ? (
          <div className="p-8 bg-card border border-card-border rounded-lg text-center flex flex-col items-center justify-center gap-2 text-gray-500">
            <Loader2 className="animate-spin text-accent-green" size={18} />
            <span>Consultando con el oráculo de Gemini...</span>
          </div>
        ) : dynamicTopics.length === 0 ? (
          <div className="p-6 bg-card border border-card-border rounded-lg text-center text-gray-400">
            No se cargaron retos dinámicos. Haz clic en "Regenerar" para activarlos.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5">
            {dynamicTopics.map((topic) => {
              const styles = getDynamicColorStyles(topic.colorKey)
              return (
                <button 
                  key={topic.id} 
                  onClick={() => startChallenge(topic.id, true)}
                  className={`w-full text-left p-3.5 bg-card border rounded-lg transition-all flex flex-col justify-between ${styles.border}`}
                >
                  <span className="font-bold text-sm">{topic.title}</span>
                  <span className="text-[10px] text-gray-400 mt-1">{topic.desc}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

    </div>
  )
}

/* ==========================================
   SPACED REPETITION / REPASO PANEL
   ========================================== */

function RepasoPanel() {
  const [dueReviews, setDueReviews] = useState([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reviewMode, setReviewMode] = useState('due')

  const fetchReviews = async (mode = 'due') => {
    setLoading(true)
    setReviewMode(mode)
    setIsFlipped(false)
    setCurrentIndex(0)

    try {
      let query = supabase
        .from('word_reviews')
        .select(`
          id,
          interval_days,
          streak,
          next_review_date,
          word_id,
          words (
            id,
            spanish_word,
            portuguese_translation,
            english_translation,
            category,
            portunol_warning,
            example_sentence
          )
        `)

      if (mode === 'due') {
        query = query.lte('next_review_date', new Date().toISOString())
      }

      const { data, error } = await query.order('next_review_date', { ascending: true })
      
      if (error) throw error
      
      const validReviews = (data || []).filter(item => item.words)
      setDueReviews(validReviews)
    } catch (err) {
      console.error("Error fetching reviews:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReviews('due')
  }, [])

  const calculateNextReviewDate = (days) => {
    const date = new Date()
    date.setDate(date.getDate() + days)
    return date.toISOString()
  }

  const handleReviewFeedback = async (quality) => {
    const activeReview = dueReviews[currentIndex]
    let newInterval = activeReview.interval_days
    let newStreak = activeReview.streak

    if (quality === 'easy') {
      newInterval = Math.max(7, Math.ceil(activeReview.interval_days * 2.5))
      newStreak += 1
    } else if (quality === 'normal') {
      newInterval = Math.max(3, Math.ceil(activeReview.interval_days * 1.5))
      newStreak += 1
    } else {
      newInterval = 1
      newStreak = 0
    }

    const nextDate = calculateNextReviewDate(newInterval)

    try {
      const { error } = await supabase
        .from('word_reviews')
        .update({
          interval_days: newInterval,
          streak: newStreak,
          next_review_date: nextDate,
          last_reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', activeReview.id)

      if (error) throw error

      setIsFlipped(false)
      setTimeout(() => {
        if (currentIndex + 1 < dueReviews.length) {
          setCurrentIndex(prev => prev + 1)
        } else {
          setDueReviews([])
          setCurrentIndex(0)
        }
      }, 200)

    } catch (err) {
      console.error("Error updating review progress:", err)
    }
  }

  const categoryLabels = {
    el_atico: { text: 'El Ático', color: 'text-accent-purple' },
    la_cantina: { text: 'La Cantina', color: 'text-accent-amber' },
    la_oficina: { text: 'La Oficina', color: 'text-accent-green' },
    la_tertulia: { text: 'La Tertulia', color: 'text-accent-blue' },
    general: { text: 'General', color: 'text-gray-400' }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12 text-gray-500 text-xs">
        <Loader2 className="animate-spin mr-2" size={16} />
        Cargando tarjetas de repaso...
      </div>
    )
  }

  if (dueReviews.length === 0) {
    return (
      <div className="space-y-4 text-xs">
        <div className="p-4 bg-card border border-card-border rounded-lg text-center py-12 space-y-4">
          <div className="flex justify-center text-accent-green">
            <Check size={40} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">¡Todo al día!</h2>
            <p className="text-gray-400 mt-1">No tienes palabras pendientes de repaso para hoy.</p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button 
              onClick={() => fetchReviews('due')}
              className="px-4 py-2 bg-card border border-card-border rounded-md text-gray-300 hover:text-white transition-colors"
            >
              Comprobar de nuevo
            </button>
            <button 
              onClick={() => fetchReviews('all')}
              className="px-4 py-2 bg-black border border-card-border rounded-md text-gray-400 hover:text-white transition-colors text-[10px]"
            >
              Forzar repaso de todo el baúl
            </button>
          </div>
        </div>
      </div>
    )
  }

  const activeReview = dueReviews[currentIndex]
  const word = activeReview.words
  const cat = categoryLabels[word.category || 'general'] || categoryLabels.general

  return (
    <div className="space-y-4 text-xs">
      <div className="flex justify-between items-center px-1">
        <div>
          <h2 className="text-base font-bold text-white">Repaso de Vocabulario</h2>
          <p className="text-gray-400 text-[10px]">
            Modo: {reviewMode === 'all' ? 'Todo el baúl' : 'Pendientes'}
          </p>
        </div>
        <span className="text-gray-400 font-semibold bg-card border border-card-border px-2.5 py-1 rounded-md">
          {currentIndex + 1} de {dueReviews.length}
        </span>
      </div>

      <button 
        onClick={() => setIsFlipped(!isFlipped)}
        className="w-full text-left bg-card border border-card-border rounded-xl p-6 min-h-[220px] flex flex-col justify-between transition-all hover:border-card-border/80 focus:outline-none"
      >
        {!isFlipped ? (
          <div className="flex-1 flex flex-col justify-between w-full h-full text-center">
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${cat.color}`}>
              {cat.text}
            </span>
            <h3 className="text-2xl font-bold text-white tracking-tight py-8">
              {word.spanish_word || 'Sin palabra'}
            </h3>
            <span className="text-[10px] text-gray-500 italic block">
              Toca para revelar traducción
            </span>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-between w-full h-full space-y-4">
            <div className="flex justify-between items-center border-b border-card-border/50 pb-2">
              <span className={`text-[10px] font-semibold uppercase tracking-wider ${cat.color}`}>
                {cat.text}
              </span>
              <span className="text-[9px] text-gray-500">
                Racha actual: {activeReview.streak} 🔥
              </span>
            </div>

            <div className="space-y-2.5 flex-1 py-1">
              <p className="text-sm">
                <span className="text-gray-500 block text-[10px] uppercase font-semibold">Pt (Nativo):</span> 
                <span className="text-white font-medium italic">{word.portuguese_translation || 'Sin traducción'}</span>
              </p>
              <p className="text-sm">
                <span className="text-gray-500 block text-[10px] uppercase font-semibold">En (L2):</span> 
                <span className="text-white font-medium italic">{word.english_translation || 'Sin traducción'}</span>
              </p>
              
              {word.portunol_warning && (
                <div className="p-2.5 bg-accent-amber/5 border border-accent-amber/10 rounded text-[10px]">
                  <p className="text-accent-amber font-semibold mb-0.5">⚠️ Portuñol Alert:</p>
                  <p className="text-gray-300 leading-normal">{word.portunol_warning}</p>
                </div>
              )}

              {word.example_sentence && (
                <p className="text-gray-400 italic leading-relaxed pt-1">
                  "{word.example_sentence}"
                </p>
              )}
            </div>

            <span className="text-[10px] text-gray-500 italic text-center block pt-2 border-t border-card-border/50">
              Toca para volver a ver la palabra
            </span>
          </div>
        )}
      </button>

      <div className="grid grid-cols-3 gap-2 pt-2">
        <button 
          onClick={(e) => { e.stopPropagation(); handleReviewFeedback('hard'); }}
          className="py-3 bg-card border border-red-500/20 hover:border-red-500/50 text-red-400 font-bold rounded-lg transition-all text-center flex flex-col items-center justify-center gap-0.5"
        >
          <span className="text-xs">Difícil</span>
          <span className="text-[8px] text-gray-500 font-normal">Re-estudiar</span>
        </button>

        <button 
          onClick={(e) => { e.stopPropagation(); handleReviewFeedback('normal'); }}
          className="py-3 bg-card border border-accent-amber/20 hover:border-accent-amber/50 text-accent-amber font-bold rounded-lg transition-all text-center flex flex-col items-center justify-center gap-0.5"
        >
          <span className="text-xs">Normal</span>
          <span className="text-[8px] text-gray-500 font-normal">Siguiente</span>
        </button>

        <button 
          onClick={(e) => { e.stopPropagation(); handleReviewFeedback('easy'); }}
          className="py-3 bg-card border border-accent-green/20 hover:border-accent-green/50 text-accent-green font-bold rounded-lg transition-all text-center flex flex-col items-center justify-center gap-0.5"
        >
          <span className="text-xs">Fácil</span>
          <span className="text-[8px] text-gray-500 font-normal">Dominada</span>
        </button>
      </div>
    </div>
  )
}

/* ==========================================
   THE VAULT / BAÚL PANEL (Searchable, Sorted & Null-Safe)
   ========================================== */

function BaulPanel({ count, onUpdate }) {
  const [words, setWords] = useState([])
  const [loading, setLoading] = useState(true)
  const [isAdding, setIsAdding] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuggesting, setIsSuggesting] = useState(false)

  // Search, Filter, and Sort States
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedFilter, setSelectedFilter] = useState('all')
  const [sortBy, setSortBy] = useState('recent')

  // Form States for New Entry (Word or Expression)
  const [spanishWord, setSpanishWord] = useState('')
  const [portugueseTranslation, setPortugueseTranslation] = useState('')
  const [englishTranslation, setEnglishTranslation] = useState('')
  const [category, setCategory] = useState('general')
  const [portunolWarning, setPortunolWarning] = useState('')
  const [exampleSentence, setExampleSentence] = useState('')

  // Fetch words in vault
  const fetchWords = async () => {
    try {
      const { data, error } = await supabase
        .from('words')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      setWords(data || [])
    } catch (err) {
      console.error("Error fetching vault words:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchWords()
  }, [])

  const deleteWord = async (id) => {
    if (!confirm("¿Eliminar palabra o expresión del baúl?")) return
    try {
      const { error } = await supabase.from('words').delete().eq('id', id)
      if (error) throw error
      setWords(prev => prev.filter(w => w.id !== id))
      onUpdate()
    } catch (err) {
      console.error("Error deleting word:", err)
    }
  }

  const calculateNextReviewDate = (days) => {
    const date = new Date()
    date.setDate(date.getDate() + days)
    return date.toISOString()
  }

  // Gemini AI Suggestion Logic
  const handleAISuggestions = async () => {
    if (!spanishWord.trim()) {
      alert("Por favor escribe primero la palabra o expresión en español.")
      return
    }
    if (!genAI) {
      alert("Cliente de Gemini no inicializado. Revisa tu API key en .env.")
      return
    }

    setIsSuggesting(true)
    try {
      const model = genAI.getGenerativeModel({ model: "gemini-3.1-flash-lite" })
      
      const prompt = `Analiza la palabra o expresión coloquial/idiomática en español: "${spanishWord.trim()}".
      Proporciona:
      1. Su traducción o equivalente más natural y común en portugués.
      2. Su traducción o equivalente más natural y común en inglés.
      3. Una advertencia breve para evitar cometer un error de "Portuñol" (especialmente comparando el portugués con el español, como falsos amigos, preposiciones incorrectas o géneros invertidos), o una nota de uso rápido si no aplica portuñol.
      4. Una frase corta de ejemplo en español natural que use la palabra o expresión.

      Devuelve ÚNICAMENTE un objeto JSON estricto con el siguiente formato, sin bloques de texto adicionales:
      {
        "portuguese": "traducción en portugués",
        "english": "traducción en inglés",
        "warning": "nota o advertencia de portuñol",
        "example": "frase de ejemplo"
      }`

      const result = await model.generateContent(prompt)
      const text = result.response.text()
      
      let cleanText = text.trim()
      if (cleanText.includes('```json')) {
        cleanText = cleanText.split('```json')[1].split('```')[0].trim()
      } else if (cleanText.includes('```')) {
        cleanText = cleanText.split('```')[1].split('```')[0].trim()
      }

      const data = JSON.parse(cleanText)
      
      if (data.portuguese) setPortugueseTranslation(data.portuguese)
      if (data.english) setEnglishTranslation(data.english)
      if (data.warning) setPortunolWarning(data.warning)
      if (data.example) setExampleSentence(data.example)

    } catch (err) {
      console.error("Error generating AI suggestions:", err)
      alert("No se pudieron autocompletar las sugerencias. Por favor escribe los campos manualmente.")
    } finally {
      setIsSuggesting(false)
    }
  }

  // Handle Form Submission
  const handleSubmitWord = async (e) => {
    e.preventDefault()
    if (!spanishWord.trim() || !portugueseTranslation.trim() || !englishTranslation.trim()) {
      alert("Por favor completa los campos obligatorios (*).")
      return
    }

    setIsSubmitting(true)
    try {
      const { data: insertedRows, error: wordErr } = await supabase
        .from('words')
        .insert({
          spanish_word: spanishWord.trim(),
          portuguese_translation: portugueseTranslation.trim(),
          english_translation: englishTranslation.trim(),
          category: category,
          portunol_warning: portunolWarning.trim() || null,
          example_sentence: exampleSentence.trim() || null
        })
        .select()

      if (wordErr) throw wordErr

      if (insertedRows && insertedRows.length > 0) {
        const newWord = insertedRows[0]
        
        const { error: reviewErr } = await supabase
          .from('word_reviews')
          .insert({
            word_id: newWord.id,
            next_review_date: calculateNextReviewDate(1)
          })
          
        if (reviewErr) throw reviewErr
      }

      setSpanishWord('')
      setPortugueseTranslation('')
      setEnglishTranslation('')
      setCategory('general')
      setPortunolWarning('')
      setExampleSentence('')
      setIsAdding(false)

      fetchWords()
      onUpdate()
    } catch (err) {
      console.error("Error saving manual entry:", err)
      alert("No se pudo guardar. Verifica si la palabra o expresión ya existe en tu baúl.")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Safe Filter & Sort Processing Logic
  const filteredWords = words
    .filter(w => {
      const wordCategory = w.category || 'general'
      if (selectedFilter !== 'all' && wordCategory !== selectedFilter) return false

      const query = searchQuery.toLowerCase().trim()
      if (!query) return true

      // Safe checks to prevent undefined.toLowerCase() crashes
      const spanish = (w.spanish_word || '').toLowerCase()
      const portuguese = (w.portuguese_translation || '').toLowerCase()
      const english = (w.english_translation || '').toLowerCase()
      const warning = (w.portunol_warning || '').toLowerCase()

      return (
        spanish.includes(query) ||
        portuguese.includes(query) ||
        english.includes(query) ||
        warning.includes(query)
      )
    })
    .sort((a, b) => {
      if (sortBy === 'alpha') {
        const spanishA = a.spanish_word || ''
        const spanishB = b.spanish_word || ''
        return spanishA.localeCompare(spanishB, 'es')
      }
      return new Date(b.created_at || 0) - new Date(a.created_at || 0)
    })

  const categoryLabels = {
    all: 'Todos',
    el_atico: 'El Ático',
    la_cantina: 'La Cantina',
    la_oficina: 'La Oficina',
    la_tertulia: 'La Tertulia',
    general: 'General'
  }

  return (
    <div className="space-y-4 text-xs">
      
      {/* 1. Header & Add Action */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-bold text-white">El Baúl (The Vault)</h2>
          <p className="text-gray-400 text-[10px]">Expresiones guardadas: {count}</p>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className={`px-3 py-1.5 rounded-md border font-medium transition-all ${
            isAdding 
              ? 'border-red-500/20 text-red-400 bg-red-500/5' 
              : 'border-accent-green/20 text-accent-green bg-accent-green/5'
          }`}
        >
          {isAdding ? 'Cancelar' : '+ Agregar Palabra/Expresión'}
        </button>
      </div>

      {/* 2. Manual Entry Form Panel */}
      {isAdding && (
        <form onSubmit={handleSubmitWord} className="p-4 bg-card border border-card-border rounded-lg space-y-3.5 animate-fadeIn">
          <h3 className="text-sm font-bold text-white mb-1">Agregar Palabra o Expresión</h3>

          <div className="space-y-1">
            <label className="text-gray-400 text-[10px] uppercase font-semibold">Palabra o Expresión *</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                required
                value={spanishWord}
                onChange={(e) => setSpanishWord(e.target.value)}
                placeholder="e.g., Hacer un ocho / Estar de afán"
                className="flex-1 bg-black border border-card-border rounded-md px-3 py-2 text-white text-xs focus:outline-none focus:border-accent-green"
              />
              <button 
                type="button"
                onClick={handleAISuggestions}
                disabled={isSuggesting || !spanishWord.trim()}
                className="px-3 bg-card border border-card-border rounded-md text-xs font-semibold text-accent-green hover:border-accent-green transition-all disabled:opacity-40"
              >
                {isSuggesting ? 'Pensando...' : 'Sugerir con IA'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-gray-400 text-[10px] uppercase font-semibold">Traducción Pt *</label>
              <input 
                type="text" 
                required
                value={portugueseTranslation}
                onChange={(e) => setPortugueseTranslation(e.target.value)}
                placeholder="Traducción en portugués"
                className="w-full bg-black border border-card-border rounded-md px-3 py-2 text-white text-xs focus:outline-none focus:border-accent-green"
              />
            </div>
            <div className="space-y-1">
              <label className="text-gray-400 text-[10px] uppercase font-semibold">Traducción En *</label>
              <input 
                type="text" 
                required
                value={englishTranslation}
                onChange={(e) => setEnglishTranslation(e.target.value)}
                placeholder="Traducción en inglés"
                className="w-full bg-black border border-card-border rounded-md px-3 py-2 text-white text-xs focus:outline-none focus:border-accent-green"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-gray-400 text-[10px] uppercase font-semibold">Categoría *</label>
            <select 
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-black border border-card-border rounded-md px-3 py-2 text-white text-xs focus:outline-none focus:border-accent-green"
            >
              <option value="general">General</option>
              <option value="el_atico">El Ático (Queer/Gay Slang)</option>
              <option value="la_cantina">La Cantina (Bar/Social)</option>
              <option value="la_oficina">La Oficina (IT Jargon)</option>
              <option value="la_tertulia">La Tertulia (Filosofía)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-gray-400 text-[10px] uppercase font-semibold">⚠️ Portuñol Warning (Opcional)</label>
            <textarea 
              value={portunolWarning}
              onChange={(e) => setPortunolWarning(e.target.value)}
              placeholder="Sugerencias de traducción o notas de falsos amigos..."
              rows={2}
              className="w-full bg-black border border-card-border rounded-md px-3 py-2 text-white text-xs focus:outline-none focus:border-accent-green resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-gray-400 text-[10px] uppercase font-semibold">Frase de Ejemplo (Opcional)</label>
            <input 
              type="text" 
              value={exampleSentence}
              onChange={(e) => setExampleSentence(e.target.value)}
              placeholder="Frase de ejemplo usando la expresión"
              className="w-full bg-black border border-card-border rounded-md px-3 py-2 text-white text-xs focus:outline-none focus:border-accent-green"
            />
          </div>

          <button 
            type="submit" 
            disabled={isSubmitting || isSuggesting}
            className="w-full py-2 bg-accent-green text-black font-bold rounded-md hover:bg-opacity-90 transition-all text-center flex items-center justify-center disabled:opacity-50"
          >
            {isSubmitting ? 'Guardando...' : 'Guardar en el Baúl'}
          </button>
        </form>
      )}

      {/* 3. Search and Sort Bar Control Panel */}
      {!isAdding && words.length > 0 && (
        <div className="space-y-2.5">
          <div className="relative flex items-center">
            <Search className="absolute left-3 text-gray-500" size={15} />
            <input 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar expresión o traducción..."
              className="w-full bg-card border border-card-border rounded-lg pl-9 pr-4 py-2 text-white placeholder-gray-500 text-xs focus:outline-none focus:border-accent-green"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 text-[10px] text-gray-500 hover:text-white"
              >
                Limpiar
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto py-1 scrollbar-hide">
            {Object.keys(categoryLabels).map((key) => (
              <button
                key={key}
                onClick={() => setSelectedFilter(key)}
                className={`px-3 py-1.5 rounded-full border text-[10px] font-semibold tracking-wide whitespace-nowrap transition-all ${
                  selectedFilter === key
                    ? 'border-accent-green text-accent-green bg-accent-green/5'
                    : 'border-card-border text-gray-400 hover:text-gray-200 bg-card'
                }`}
              >
                {categoryLabels[key]}
              </button>
            ))}
          </div>

          <div className="flex justify-between items-center text-[10px] text-gray-500 px-1 pt-0.5">
            <span>Mostrando {filteredWords.length} resultados</span>
            <div className="flex items-center gap-2">
              <span>Ordenar por:</span>
              <button 
                onClick={() => setSortBy(sortBy === 'recent' ? 'alpha' : 'recent')}
                className="font-bold text-gray-300 hover:text-white underline transition-all"
              >
                {sortBy === 'recent' ? 'Más Recientes' : 'Alfabético (A-Z)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Words List View */}
      {loading ? (
        <div className="flex justify-center items-center py-12 text-gray-500">
          <Loader2 className="animate-spin mr-2" size={16} />
          Cargando baúl...
        </div>
      ) : filteredWords.length === 0 ? (
        <div className="p-4 bg-card border border-card-border rounded-lg text-center py-12">
          <p className="text-sm text-gray-400">No se encontraron resultados.</p>
          <p className="text-xs text-gray-500 mt-1">Prueba a escribir otro término o cambia el filtro de categoría.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredWords.map((w) => (
            <div key={w.id} className="p-3 bg-card border border-card-border rounded-lg space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-base font-bold text-white tracking-tight">{w.spanish_word || 'Sin palabra'}</h4>
                  <span className="text-[9px] text-gray-500 font-semibold uppercase tracking-wider">
                    {(w.category || 'general').replace('_', ' ')}
                  </span>
                </div>
                <button 
                  onClick={() => deleteWord(w.id)}
                  className="text-gray-500 hover:text-red-400 text-[10px] transition-colors"
                >
                  Eliminar
                </button>
              </div>
              <div className="space-y-1 border-t border-card-border/50 pt-2 leading-relaxed">
                <p>
                  <span className="text-gray-500 text-[9px] font-semibold uppercase mr-1">Pt:</span> 
                  <span className="text-gray-200 italic font-medium">{w.portuguese_translation || 'Sin traducción'}</span>
                </p>
                <p>
                  <span className="text-gray-500 text-[9px] font-semibold uppercase mr-1">En:</span> 
                  <span className="text-gray-200 italic font-medium">{w.english_translation || 'Sin traducción'}</span>
                </p>
                {w.portunol_warning && (
                  <div className="text-accent-amber mt-1.5 bg-accent-amber/5 p-2 rounded border border-accent-amber/10 text-[10px] leading-normal">
                    ⚠️ {w.portunol_warning}
                  </div>
                )}
                {w.example_sentence && (
                  <p className="text-gray-400 mt-1.5 italic text-[10px] leading-relaxed">
                    "{w.example_sentence}"
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ==========================================
   CONFIG / AJUSTES PANEL
   ========================================== */

function AjustesPanel({ dbStatus }) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-white">Configuración</h2>

      <div className="space-y-3">
        {/* Profile Card */}
        <div className="p-4 bg-card border border-card-border rounded-lg space-y-2">
          <h3 className="text-sm font-semibold text-gray-300">Linguistic Profile</h3>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2 bg-black/40 rounded border border-card-border">
              <span className="text-[10px] text-gray-500 block">L1</span>
              <span className="font-bold text-gray-300">Português</span>
            </div>
            <div className="p-2 bg-black/40 rounded border border-card-border">
              <span className="text-[10px] text-gray-500 block">L2</span>
              <span className="font-bold text-gray-300">English</span>
            </div>
            <div className="p-2 bg-black/40 rounded border border-card-border">
              <span className="text-[10px] text-gray-500 block">L3 Target</span>
              <span className="font-bold text-accent-green">Spanish C1</span>
            </div>
          </div>
        </div>

        {/* Database Status */}
        <div className="p-4 bg-card border border-card-border rounded-lg flex justify-between items-center text-sm">
          <span className="text-gray-400">Database Status:</span>
          <span className={`font-medium ${dbStatus ? 'text-accent-green' : 'text-red-500'}`}>
            {dbStatus ? 'Connected (Supabase)' : 'Disconnected'}
          </span>
        </div>
      </div>
    </div>
  )
}
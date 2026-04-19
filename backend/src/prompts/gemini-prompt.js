const { GoogleGenAI, Type, Schema } = require('@google/genai');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || 'AIzaSy_MOCK_api_key_for_local_testing' });

// System instructions that guide the model
const propertyExtractionInstruction = `
You are a highly capable AI assistant operating within a Real Estate CRM system.
Your job is to read or listen to property descriptions (transcriptions from agents, or typed text in any language) and precisely extract the data fields representing the property details into a structured JSON format.

The user will provide you with the raw property data, the intended property type ('house' or 'plot'), and the transaction type ('sell', 'rent', 'lease').

If the property_type is 'house', you should extract these fields:
- title, description, price, city, locality, pincode, facing
- bhk, bathrooms, balconies, carpet_area_sqft, built_up_area_sqft
- floor_no, total_floors, furnishing (fully/semi/unfurnished), parking_covered, parking_open
- possession_date (if mentioned), possession (ready_to_move/under_construction)
- society_name, amenities (array of strings)

If the property_type is 'plot', you should extract these fields:
- title, description, price, city, locality, pincode, facing
- area_sqft, length_ft, breadth_ft, open_sides
- construction_done (boolean), construction_desc
- boundary_wall (boolean)
- floors_allowed, is_corner_plot (boolean), dtcp_approved (boolean)
- plot_sub_type (residential/commercial/industrial)

Only extract factual data. If a field isn't mentioned or cannot be inferred with certainty, specify it as null, 0, or false appropriately.
Double check any price mappings (e.g. 1.2 Crore = 12000000, 50 Lakhs = 5000000). Ensure numeric fields are returned as numbers.
`;

const extractPropertyData = async (rawContent, isAudioBuffer, propertyType, transactionType, language) => {
  try {
    const promptContext = `Property Type: ${propertyType}\nTransaction Type: ${transactionType}\nClient Language: ${language}\n\nPlease analyze the provided input and return the JSON values.`;
    
    // Choose the schema based on property type
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        price: { type: Type.NUMBER },
        city: { type: Type.STRING },
        locality: { type: Type.STRING },
        pincode: { type: Type.STRING },
        facing: { type: Type.STRING }
      }
    };

    if (propertyType === 'house') {
      Object.assign(responseSchema.properties, {
        bhk: { type: Type.NUMBER },
        bathrooms: { type: Type.NUMBER },
        balconies: { type: Type.NUMBER },
        carpet_area_sqft: { type: Type.NUMBER },
        built_up_area_sqft: { type: Type.NUMBER },
        floor_no: { type: Type.NUMBER },
        total_floors: { type: Type.NUMBER },
        furnishing: { type: Type.STRING },
        parking_covered: { type: Type.NUMBER },
        parking_open: { type: Type.NUMBER },
        possession: { type: Type.STRING },
        society_name: { type: Type.STRING },
        amenities: { type: Type.ARRAY, items: { type: Type.STRING } }
      });
    } else {
      // plot
      Object.assign(responseSchema.properties, {
        area_sqft: { type: Type.NUMBER },
        length_ft: { type: Type.NUMBER },
        breadth_ft: { type: Type.NUMBER },
        open_sides: { type: Type.NUMBER },
        construction_done: { type: Type.BOOLEAN },
        construction_desc: { type: Type.STRING },
        boundary_wall: { type: Type.BOOLEAN },
        floors_allowed: { type: Type.NUMBER },
        is_corner_plot: { type: Type.BOOLEAN },
        dtcp_approved: { type: Type.BOOLEAN },
        plot_sub_type: { type: Type.STRING }
      });
    }

    const contentArray = [];
    if (isAudioBuffer) {
      // Input is audio
      contentArray.push({
        inlineData: {
          data: rawContent.toString("base64"),
          mimeType: "audio/mp4"
        }
      });
    } else {
      // Input is text
      contentArray.push(rawContent);
    }
    contentArray.push(promptContext); // include instructions context

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: contentArray,
      config: {
        systemInstruction: propertyExtractionInstruction,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      }
    });

    const outputJson = JSON.parse(response.text);
    return outputJson;
  } catch (error) {
    console.error("Error in extractPropertyData:", error);
    throw new Error('Gemini API Extraction failed');
  }
};

const generatePropertyEmbedding = async (description) => {
  try {
    const response = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: description,
    });
    // return the array of floats
    return response.embeddings[0].values;
  } catch (err) {
    console.error("Error in generatePropertyEmbedding:", err);
    throw new Error('Failed to generate embedding');
  }
}

module.exports = {
  extractPropertyData,
  generatePropertyEmbedding
};

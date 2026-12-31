package cn.miyf.kitchen.controller.admin;

import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.helpers.DefaultHandler;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.regex.Pattern;

/** 食材图标以本站公开图片提供，仅接受静态矢量图形及其局部渐变、裁剪和蒙版。 */
final class IngredientSvg {
    private static final String SVG = "http://www.w3.org/2000/svg";
    private static final Set<String> ELEMENTS = Set.of("svg", "g", "path", "rect", "circle", "ellipse",
            "line", "polyline", "polygon", "defs", "linearGradient", "radialGradient", "stop",
            "clipPath", "mask", "title", "desc");
    private static final Set<String> ATTRIBUTES = Set.of("id", "viewBox", "width", "height", "preserveAspectRatio",
            "version", "d", "points", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry",
            "fx", "fy", "transform", "opacity", "color", "fill", "fill-opacity", "fill-rule", "stroke",
            "stroke-width", "stroke-opacity", "stroke-linejoin", "stroke-linecap", "stroke-miterlimit",
            "stroke-dasharray", "stroke-dashoffset", "clip-path", "clip-rule", "clipPathUnits", "mask",
            "maskUnits", "maskContentUnits", "gradientUnits", "gradientTransform", "spreadMethod", "offset",
            "stop-color", "stop-opacity", "vector-effect", "aria-hidden", "role");
    private static final Pattern LOCAL = Pattern.compile("url\\(#[A-Za-z0-9_.-]+\\)");
    private static final Pattern PAINT = Pattern.compile("[a-zA-Z]+|#[a-fA-F0-9]{3,8}|(?:rgb|hsl)a?\\([0-9.% ,/+\\-]+\\)");

    private IngredientSvg() {}

    /** 禁用 DTD、实体和外部访问；保留合法图形的原始排版，方便下载后继续编辑。 */
    static String validate(String source) {
        String svg = source.strip();
        if (svg.isEmpty() || svg.getBytes(StandardCharsets.UTF_8).length > 262144) throw invalid();
        try {
            var factory = DocumentBuilderFactory.newDefaultNSInstance();
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            factory.setAttribute("jdk.xml.maxElementDepth", "48");
            var parser = factory.newDocumentBuilder();
            parser.setErrorHandler(new DefaultHandler());
            var doc = parser.parse(new InputSource(new StringReader(svg)));
            if (!"svg".equals(doc.getDocumentElement().getTagName())
                    || (doc.getXmlEncoding() != null && !"UTF-8".equalsIgnoreCase(doc.getXmlEncoding()))) throw invalid();
            checkChildren(doc);
            return svg;
        } catch (SAXException | IOException ex) {
            throw invalid();
        } catch (ParserConfigurationException ex) {
            throw new IllegalStateException("无法初始化 SVG 安全校验", ex);
        }
    }

    /** 包括根元素外的节点，防止通过 XML 样式表、事件、外链或非 SVG 命名空间引入活动内容。 */
    private static void checkChildren(Node parent) {
        for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (node.getNodeType() == Node.COMMENT_NODE || node.getNodeType() == Node.TEXT_NODE) continue;
            if (!(node instanceof Element element) || !SVG.equals(element.getNamespaceURI())
                    || !ELEMENTS.contains(element.getTagName())) throw invalid();
            var attributes = element.getAttributes();
            for (int i = 0; i < attributes.getLength(); i++) {
                var attr = attributes.item(i);
                String name = attr.getNodeName();
                String value = attr.getNodeValue().strip();
                if (XMLConstants.XMLNS_ATTRIBUTE_NS_URI.equals(attr.getNamespaceURI())) continue;
                if (!ATTRIBUTES.contains(name)) throw invalid();
                if (Set.of("fill", "stroke", "color", "stop-color", "clip-path", "mask").contains(name)
                        && !PAINT.matcher(value).matches() && !LOCAL.matcher(value).matches()) throw invalid();
            }
            checkChildren(element);
        }
    }

    private static BusinessException invalid() {
        return new BusinessException(ErrorCode.BAD_REQUEST, "请上传 256 KB 以内的静态 SVG，仅支持矢量路径和图形属性，不支持脚本、样式表、嵌入图片或外链");
    }
}

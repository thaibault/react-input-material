// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {Mapping} from 'clientnode'
import type {
    ForwardedRef,
    KeyboardEvent as ReactKeyboardEvent,
    ReactElement,
    SyntheticEvent,
    // NOTE: can be "RefObject" directly when migrated to react19.
    MutableRefObject as RefObject
} from 'react'
import type {PropertiesValidationMap} from 'web-component-wrapper/type'

import type {NormalizedSelection} from '../../type'

import type {
    InputReference,
    MenuReference,
    TextAreaProperties,
    TextFieldProperties,
    TextInputProperties,
    TypeTextInputProperties
} from '../../implementations/type'

import type {Reference as CodeMirrorReference} from './CodeMirror/index'
import type {IconPresetContext} from './render'
import type {Reference as TipTapReference} from './Tiptap/index'

import type {
    AdapterWithReferences,
    CodeMirrorProperties as CodeEditorProperties,
    Component,
    DefaultProperties,
    ModelState,
    Properties,
    Props,
    State,
    TiptapProperties as RichTextEditorProperties,
    ValueState
} from './type'

import {copy, equals, extend, LOCALES} from 'clientnode'

import {
    forwardRef,
    lazy,
    memo as memoize,
    Suspense,
    useId,
    useImperativeHandle,
    useState
} from 'react'
import {useMemorizedValue, useReferenceState} from 'react-generic-tools'

import Menu from '#implementations/Menu'
import Select from '#implementations/Select'
import TextField from '#implementations/TextField'
import Textarea from '#implementations/TextArea'

import {
    determineInitialValue,
    determineInitialRepresentation,
    getLabelAndValues,
    normalizeSelection,
    translateKnownSymbols,
    wrapStateSetter
} from '../../helper'

import WrapConfigurations from '../Wrapper/WrapConfigurations'

import {
    CSS_CLASS_NAMES, preventEnterKeyPropagation, usePropertiesChangedIndicator
} from './helper'
import {useEventHandlers} from './eventHandlers'
import {
    useDisabledSelectionKeyCapture,
    useInitialPropertiesConsolidation,
    useInitialSelectionAriaAttributes,
    useInputAttributeSynchronization
} from './lifecycle'
import {
    determineControlState,
    determineEditor,
    determineEditorProperties,
    determineTransformer,
    determineTypeConstraints,
    deriveMissingPropertiesFromState,
    getConsolidatedProperties
} from './properties'
import {
    applyIconPreset,
    determineNativeType,
    determineSuggestions,
    renderHelpText,
    wrapAnimationConditionally,
    wrapIconWithTooltip
} from './render'
import TRANSFORMER from './transformer'
import {
    defaultModelState, defaultProperties, propertyTypes, renderProperties
} from './type'
// endregion
export {
    CODE_EDITOR_OPTIONS,

    CSS_CLASS_NAMES,

    determineValidationState,
    preventEnterKeyPropagation,
    suggestionMatches,

    TIPTAP_DEFAULT_OPTIONS
} from './helper'
export const INPUT_TRANSFORMER = TRANSFORMER
/*
    NOTE: Editors (and their heavy dependencies) are only loaded when an input
    really needs them. They are referenced via their public package entry
    points to remain separate modules in the final bundle (instead of
    internal chunks which could not be resolved by consumers).
*/
const CodeEditorComponent = lazy(() =>
    import('react-input-material/components/TextInput/CodeMirror')
)
const RichTextEditorComponent = lazy(() =>
    import('react-input-material/components/TextInput/Tiptap')
)

/**
 * Generic text input wrapper component which automatically determines a useful
 * input field depending on given model specification.
 * Dataflow:
 * 1. On-Render all states are merged with given properties into a normalized
 *    property object.
 * 2. Properties, corresponding state values and sub node instances are saved
 *    into a "ref" object (to make them accessible from the outside for example
 *    for wrapper like web-components).
 * 3. Event handler saves corresponding data modifications into state and
 *    normalized properties object.
 * 4. All state changes except selection changes trigger an "onChange" event
 *    which delivers the consolidated properties object (with latest
 *    modifications included).
 * @property displayName - Descriptive name for component to show in web
 * developer tools.
 * @param props - Given components properties.
 * @param reference - Reference object to forward internal state.
 * @returns React elements.
 */
export const TextInputInner = function<Type = unknown>(
    props: Props<Type>, reference?: ForwardedRef<AdapterWithReferences<Type>>
): ReactElement {
    const defaultID = useId()
    const id = props.id ?? defaultID
    // region context helper
    // endregion
    // region properties
    const givenProps: Props<Type> = translateKnownSymbols(props)

    const [editorIsActive, setEditorIsActive] = useState(
        givenProps.editorIsInitiallyActive || false
    )
    const [hidden, setHidden] = useState<boolean | undefined>()
    const [isSuggestionOpen, setIsSuggestionOpen] = useState<boolean>(false)
    const [showDeclaration, setShowDeclaration] = useState<boolean>(false)

    let initialValue: null | Type = determineInitialValue<Type>(
        givenProps, TextInput.defaultProperties.model.default as Type
    )
    if (initialValue instanceof Date)
        initialValue = (initialValue.getTime() / 1000) as unknown as Type
    /*
        NOTE: Extend default properties with given properties while letting
        default property object untouched for unchanged usage in other
        instances.
    */
    const givenProperties: Props<Type> = extend<Props<Type>>(
        true,
        copy<Props<Type>>(TextInput.defaultProperties as Props<Type>),
        givenProps
    )

    const {transformer} =
        determineTransformer<Type>(givenProperties, TextInput.transformer)
    // region selection normalization
    let [selection, setSelection] =
        useState<AbortController | Properties['selection']>()
    if (givenProperties.selection || givenProperties.model?.selection)
        selection =
            givenProperties.selection ||
            givenProperties.model?.selection
    if (
        !selection &&
        (givenProperties.type || givenProperties.model?.type) === 'boolean'
    )
        selection = [
            {label: 'No', value: false},
            {label: 'Yes', value: true}
        ]
    const normalizedSelection: NormalizedSelection | null | undefined =
        selection instanceof AbortController ?
            [] :
            normalizeSelection(selection, givenProperties.labels)
    const [suggestionLabels, suggestionValues] =
        selection instanceof AbortController ?
            [[], []] :
            getLabelAndValues(normalizedSelection)
    // endregion
    /*
        NOTE: This values have to share the same state item since they have to
        be updated in one event loop (set state callback).
    */
    let [valueState, setValueState] = useState<ValueState<Type, ModelState>>(
        () => ({
            modelState: {...TextInput.defaultModelState},
            representation: determineInitialRepresentation<Type>(
                givenProperties,
                TextInput.defaultProperties as
                    unknown as
                    DefaultProperties<Type>,
                initialValue,
                transformer,
                normalizedSelection
            ),
            value: initialValue
        })
    )
    /*
        NOTE: Sometimes we need real given properties or derived (default
        extended) "given" properties.
    */
    const {controlled, representationControlled} =
        determineControlState<Type>(givenProps, givenProperties)

    deriveMissingPropertiesFromState<Type>(
        givenProperties,
        {editorIsActive, hidden, showDeclaration, valueState},
        representationControlled
    )

    const properties: Properties<Type> = getConsolidatedProperties<Type>(
        givenProperties,
        TextInput.defaultProperties as unknown as DefaultProperties<Type>,
        transformer,
        controlled
    )

    if (properties.hidden === undefined)
        properties.hidden = properties.name.startsWith('password')
    /// region synchronize properties into state where values are not controlled
    if (properties.editorIsActive !== editorIsActive)
        setEditorIsActive(properties.editorIsActive)
    if (properties.hidden !== hidden)
        setHidden(properties.hidden)
    if (properties.showDeclaration !== showDeclaration)
        setShowDeclaration(properties.showDeclaration)

    const currentValueState: ValueState<Type, ModelState> = {
        modelState: properties.model.state as ModelState,
        representation: properties.representation,
        value: properties.value ?? null
    }
    /*
        NOTE: If value is controlled only trigger/save state changes when model
        state has changed.
    */
    if (
        !controlled &&
        (
            !equals(properties.value, valueState.value) ||
            properties.representation !== valueState.representation
        ) ||
        !equals(properties.model.state, valueState.modelState)
    )
        setValueState(currentValueState)
    if (controlled)
        setValueState = wrapStateSetter<ValueState<Type, ModelState>>(
            setValueState, currentValueState
        )
    /// endregion
    const propertiesChangedIndicator =
        usePropertiesChangedIndicator<Type>(properties)
    const [inputReference, setInputReference] = useReferenceState<
        CodeMirrorReference | InputReference | TipTapReference | null
    >(null)
    const [menuReference, setMenuReference] =
        useReferenceState<MenuReference | null>(null)
    const [wrapperReference, setWrapperReference] =
        useReferenceState<HTMLDivElement | null>(null)
    const {
        currentRenderableSuggestions,
        currentSuggestionLabels,
        currentSuggestionValues,
        useSuggestions
    } = determineSuggestions<Type>(
        properties, normalizedSelection, suggestionLabels, suggestionValues
    )
    const isSelection: boolean =
        (Boolean(normalizedSelection) || Boolean(properties.labels)) &&
        !useSuggestions
    // endregion
    // region event handler
    const {
        onBlur,
        onChange,
        onChangeEditorIsActive,
        onChangeShowDeclaration,
        onChangeValue,
        onClick,
        triggerOnFocusAndOpenSuggestions,
        onFocus,
        onKeyDown,
        onKeyUp
    } = useEventHandlers<Type>({
        controlled,
        currentSuggestionLabels,
        defaultProperties:
            TextInput.defaultProperties as unknown as DefaultProperties<Type>,
        inputReference,
        isSelection,
        menuReference,
        normalizedSelection,
        properties,
        propertiesChangedIndicator,
        representationControlled,
        setEditorIsActive,
        setIsSuggestionOpen,
        setSelection,
        setShowDeclaration,
        setValueState,
        transformer,
        useSuggestions,
        wrapperReference
    })
    // endregion
    // region export references
    useImperativeHandle(
        reference,
        (): AdapterWithReferences<Type> => {
            const state: State<Type> =
                {modelState: properties.model.state} as State<Type>

            for (const name of [
                'editorIsActive', 'hidden', 'showDeclaration'
            ] as const)
                if (!Object.prototype.hasOwnProperty.call(givenProps, name))
                    state[name] = properties[name] ?? false

            if (!representationControlled)
                state.representation = properties.representation
            if (!controlled)
                state.value = properties.value

            return {
                properties,
                references: {
                    input: inputReference,
                    menu: menuReference,
                    wrapper: wrapperReference
                },
                state
            }
        },
        [
            propertiesChangedIndicator,

            inputReference,
            menuReference,
            wrapperReference
        ]
    )
    // endregion
    // region intermediate render properties
    const textInputProperties: Partial<TextInputProperties<Type>> = {
        ref: setInputReference as unknown as RefObject<InputReference | null>,
        /*
            NOTE: If not, set label with forbidden symbols will automatically
            be used.
        */
        id,

        componentProperties: properties.componentProperties,
        domNodeProperties: properties.domNodeProperties,

        onClick,
        onFocus: triggerOnFocusAndOpenSuggestions,

        disabled: properties.disabled,
        invalid: (
            properties.invalid &&
            properties.showValidationState &&
            (properties.showInitialValidationState || properties.visited)
        ),

        helpText: {
            children: renderHelpText<Type>({
                id,
                onChangeEditorIsActive,
                onChangeShowDeclaration,
                properties,
                transformer
            }),
            persistent: true
        },
        name: properties.name || properties.description,
        label: properties.description || properties.name
        /*
            NOTE: Validation is not handled by the low level component like
            this:

            pattern: properties.pattern,
            required: properties.required
        */
    }
    const typeTextInputProperties: Partial<TypeTextInputProperties<Type>> = {
        placeholder: properties.placeholder,
        characterCount:
            typeof properties.maximumLength === 'number' &&
            !isNaN(properties.maximumLength) &&
            properties.maximumLength >= 0,

        value: properties.representation as Type,

        /*
            NOTE: Disabled input fields are not focusable via keyboard which
            makes them unreachable for blind people using e.g. screen readers.
            That's why the label gets a tabindex to make the input focusable.
        */
        domNodeProperties: {
            'tab-index': properties.disabled ? '0' : '-1',
            ...properties.domNodeProperties
        },

        onKeyUp
    }

    const {isAdvancedEditor, isCodeEditor} = determineEditor<Type>(properties)

    // endregion
    const typeTextConstraints: Mapping<unknown> =
        determineTypeConstraints<Type>(properties, transformer)
    // region live-cycle
    useInputAttributeSynchronization<Type>(
        inputReference, id, properties, useSuggestions
    )
    useInitialSelectionAriaAttributes(isSelection, wrapperReference)
    useDisabledSelectionKeyCapture<Type>(
        isSelection, wrapperReference, properties
    )
    useInitialPropertiesConsolidation<Type>(properties, onChange)
    // endregion
    const editorProperties: CodeEditorProperties | RichTextEditorProperties =
        determineEditorProperties<Type>(properties, isAdvancedEditor)
    const iconPresetContext: IconPresetContext<Type> = {
        controlled,
        onChange,
        onChangeValue,
        properties,
        setHidden,
        transformer: TextInput.transformer
    }
    // region main markup
    return <WrapConfigurations
        strict={TextInput.strict}
        themeConfiguration={properties.themeConfiguration}
        tooltip={properties.tooltip}
    >
        <div
            ref={setWrapperReference}

            className={[CSS_CLASS_NAMES.textInput]
                .concat(properties.className)
                .join(' ')
            }
            style={properties.styles}

            onBlur={onBlur}
            onKeyDown={onKeyDown}

            {...(useSuggestions ? {role: 'search'} : {})}
        >
            {wrapAnimationConditionally(
                <Select<Type>
                    {...textInputProperties}

                    name={properties.name}

                    onChange={onChangeValue}
                    onClick={onClick}
                    onKeyDown={useMemorizedValue(
                        (event: ReactKeyboardEvent) => {
                            /*
                                Avoid scrolling page interactions when
                                navigating through option.
                            */
                            if (!(properties.disabled || event.code === 'Tab'))
                                event.preventDefault()
                        }
                    )}

                    options={normalizedSelection as NormalizedSelection}
                    value={properties.value as Type}
                />,
                isSelection
            )}
            {isAdvancedEditor ?
                <Suspense fallback="">{isCodeEditor ?
                    wrapAnimationConditionally(
                        <CodeEditorComponent
                            {...textInputProperties}
                            {...typeTextInputProperties as
                                Partial<CodeEditorProperties>
                            }
                            {...typeTextConstraints}

                            onChange={onChangeValue as
                                CodeEditorProperties['onChange']
                            }

                            {...editorProperties as
                                Partial<CodeEditorProperties>
                            }

                            ref={
                                setInputReference
                            }
                        />,
                        isAdvancedEditor
                    ) :
                    <RichTextEditorComponent
                        {...textInputProperties as
                            Partial<RichTextEditorProperties>
                        }
                        {...typeTextInputProperties as
                            Partial<RichTextEditorProperties>
                        }
                        {...typeTextConstraints}

                        onChange={onChangeValue as
                            RichTextEditorProperties['onChange']
                        }

                        {...editorProperties as
                            Partial<RichTextEditorProperties>
                        }

                        ref={
                            setInputReference
                        }
                    />
                }</Suspense> :
                ''
            }
            {wrapAnimationConditionally(
                <div>
                    {useSuggestions ?
                        <Menu
                            ref={
                                setMenuReference as
                                    unknown as
                                    RefObject<MenuReference>
                            }

                            onKeyDown={preventEnterKeyPropagation}
                            pending={selection instanceof AbortController}

                            classNames={[CSS_CLASS_NAMES.textInputSuggestions]}
                            itemClassNames={[
                                CSS_CLASS_NAMES.textInputSuggestionsSuggestion
                            ]}
                            pendingClassNames={[
                                CSS_CLASS_NAMES.textInputSuggestionsPending
                            ]}

                            onFocus={onFocus}
                            onSelect={(event: SyntheticEvent) => {
                                onChangeValue(
                                    currentSuggestionValues[
                                        (event as
                                            unknown as
                                            {detail: {index: number}}
                                        )
                                            .detail.index
                                    ] as Type,
                                    (event as
                                        unknown as
                                        {detail: {index: number}}
                                    ).detail.index
                                )
                                setIsSuggestionOpen(false)
                            }}
                            open={
                                Boolean(currentSuggestionLabels.length) &&
                                isSuggestionOpen &&
                                /*
                                    NOTE: If single possibility is already
                                    selected avoid showing this suggestion.
                                */
                                !(
                                    currentSuggestionLabels.length === 1 &&
                                    currentSuggestionLabels[0] ===
                                        properties.representation
                                )
                            }

                            options={currentRenderableSuggestions}
                        /> :
                        ''
                    }
                    {
                        properties.type === 'string' &&
                        properties.editor !== 'plain' ?
                            <Textarea
                                {...textInputProperties as
                                    Partial<TextInputProperties<string>>
                                }
                                {...typeTextInputProperties as
                                    Partial<TypeTextInputProperties<string>>
                                }
                                {...typeTextConstraints
                                }

                                ref={setInputReference
                                }

                                onChange={
                                    onChangeValue as
                                        TextAreaProperties['onChange']
                                }
                            /> :
                            <TextField
                                {...textInputProperties}
                                {...typeTextInputProperties as
                                    Partial<TextFieldProperties>
                                }
                                {...typeTextConstraints}

                                onChange={onChangeValue as
                                    TextFieldProperties['onChange']
                                }

                                leadingIcon={wrapIconWithTooltip(
                                    applyIconPreset<Type>(
                                        properties.leadingIcon,
                                        iconPresetContext
                                    )
                                )}
                                trailingIcon={wrapIconWithTooltip(
                                    applyIconPreset<Type>(
                                        properties.trailingIcon,
                                        iconPresetContext
                                    )
                                )}

                                type={determineNativeType<Type>(
                                    properties, transformer, useSuggestions
                                )}
                            />
                    }
                </div>,
                !(isAdvancedEditor || isSelection),
                properties.editor.startsWith('code')
            )}
        </div>
    </WrapConfigurations>
    /// endregion
}
// NOTE: This is useful in react dev tools.
TextInputInner.displayName = 'TextInput/index'
/**
 * Wrapping web component compatible react component.
 * @property defaultModelState - Initial model state.
 * @property defaultProperties - Initial property configuration.
 * @property locales - Defines input formatting locales.
 * @property propTypes - Triggers reacts runtime property value checks.
 * @property strict - Indicates whether we should wrap render output in react's
 * strict component.
 * @property transformer - Text input data transformation specifications.
 * @property wrapped - Wrapped component.
 * @param props - Given components properties.
 * @param reference - Reference object to forward internal state.
 * @returns React elements.
 */
export const TextInput = memoize(forwardRef(TextInputInner)) as
    unknown as
    Component<typeof TextInputInner>
// region static properties
/// region web-component hints
TextInput.wrapped = TextInputInner
TextInput.webComponentAdapterWrapped = 'react'
/// endregion
TextInput.defaultModelState = defaultModelState
/*
    NOTE: We set values to "undefined" to identify whether these values where
    provided via "props" and should shadow a state saved valued.
*/
TextInput.defaultProperties = {
    ...defaultProperties,
    model: {
        ...defaultProperties.model,
        // Trigger initial determination.
        state: undefined,
        value: undefined
    },
    representation: undefined,
    value: undefined
}
TextInput.locales = LOCALES
TextInput.propTypes = propertyTypes as PropertiesValidationMap
TextInput.renderProperties = renderProperties
TextInput.strict = false
TextInput.transformer = TRANSFORMER
// endregion
export default TextInput
